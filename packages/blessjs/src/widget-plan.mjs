import { parsePage, referencesPage } from './split.mjs'
import { staticView, standardInputs } from './static-view.mjs'

const component = name => /^[A-Z][A-Za-z0-9_]*$/.test(name)
const fn = node => ['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(node?.type) &&
  !node.async && !node.generator && !node.decorators?.length
const erased = node => ['EmptyStatement','TSTypeAliasDeclaration','TSInterfaceDeclaration'].includes(node.type) ||
  node.importKind === 'type' || node.exportKind === 'type'
const styles = node => node.type === 'ImportDeclaration' && !node.specifiers.length && node.source.value.endsWith('.css')
const binding = node => node.type === 'VariableDeclaration' && node.kind === 'const' && node.declarations.length === 1 &&
  node.declarations[0].id.type === 'Identifier' && fn(node.declarations[0].init) ? node.declarations[0].id.name :
  fn(node) ? node.id?.name : null
const react = node => node.type === 'ImportDeclaration' && node.source.value === 'react' && node.specifiers.length > 0
// Permit the framework hook inside an island without pulling in the page.
// The graph pass also verifies that the import reaches this SDK's entry.
const hydration = node => node.type === 'ImportDeclaration' && node.source.value === 'blessjs' &&
  node.specifiers.length > 0 && node.specifiers.every(s => s.importKind === 'type' ||
    (s.type === 'ImportSpecifier' && s.imported.name === 'useHydrated'))

function importComponents(item,imports,names) {
  if (!/^\.\.?\//.test(item.source.value) || !item.specifiers.length || item.attributes?.length) return false
  const bindings = []
  for (const spec of item.specifiers) {
    if (spec.importKind === 'type') continue
    const name = spec.local.name
    if (!component(name) || spec.type === 'ImportNamespaceSpecifier') return false
    names.add(name)
    bindings.push(spec.type === 'ImportDefaultSpecifier' ? 'default' : spec.imported.name)
  }
  if (!bindings.length || imports.has(item.source.value)) return false
  imports.set(item.source.value, bindings)
  return true
}

// A reusable component that does nothing except display its inputs should
// not cost a React root. Check every declaration, even unused ones, and track
// local calls by name. Unresolved imports are obligations for the graph pass.
export function contentPlan(ast, flags, layout = false, library = false) {
  if (ast.program.directives.length || ast.comments?.some(comment=>/@jsx/i.test(comment.value))) return
  const imports = new Map(), names = new Set(), functions = new Map(), exposed = new Set()
  let entry
  for (const item of ast.program.body) {
    if (erased(item) || styles(item)) continue
    if (item.type === 'ImportDeclaration') {
      if (!importComponents(item,imports,names)) return
      continue
    }
    if (item.type === 'ExportDefaultDeclaration') {
      if (!fn(item.declaration)) return
      entry = item
      exposed.add('default')
      continue
    }
    const value = item.declaration ?? item
    const name = binding(value)
    if (!name || !component(name)) return
    const declaration = fn(value) ? value : value.declarations[0].init
    if (declaration.type === 'FunctionExpression' && declaration.id && declaration.id.name !== name) return
    functions.set(name,{type:'ExportDefaultDeclaration',declaration})
    if (item.type === 'ExportNamedDeclaration') exposed.add(name)
  }
  if (!library && !entry) return
  const unit = item => ({program:{directives:[],body:[item]}})
  const active = new Set()
  function accepts(name) {
    if (names.has(name)) return true
    if (!functions.has(name) || active.has(name) || active.size >= 64) return false
    active.add(name)
    const safe = staticView(unit(functions.get(name)),false,{componentProps:true,accepts})
    active.delete(name)
    if (safe) names.add(name)
    return safe
  }
  if (entry && !staticView(unit(entry),layout,library ? {componentProps:true,accepts} : {...flags,accepts})) return
  for (const name of functions.keys()) if (!accepts(name)) return
  return {imports,exposed}
}

// Follow the files actually resolved by the browser build. Cache separately
// per resolved file, never by import spelling or component name. A cycle,
// external module, custom JSX transform or unknown export means full React.
export function contentVerifier(inputs,sources) {
  const cache = new Map()
  function verify(file,plan,depth) {
    if (!plan || !standardInputs(inputs[file],plan.imports)) return false
    for (const [specifier,bindings] of plan.imports) {
      const path = inputs[file].imports.find(item=>item.original===specifier)?.path
      if (!path || !sources.has(path) || !/\.[jt]sx$/.test(path) || depth >= 64) return false
      if (!cache.has(path)) {
        cache.set(path,null)
        let nested
        try { nested = contentPlan(parsePage(sources.get(path),path),{},false,true) }
        catch { return false }
        if (verify(path,nested,depth+1)) cache.set(path,nested.exposed)
      }
      const exposed = cache.get(path)
      if (!exposed || !bindings.every(name=>exposed.has(name))) return false
    }
    return true
  }
  return (file,policy) => policy?.html ? standardInputs(inputs[file]) : verify(file,policy?.content,0)
}

// The normal browser entry remains available for incoming client navigations.
// Compile a second *entry*, in the same graph, with only the closed component
// declarations. Re-exporting them from the page would make esbuild put the
// entire page in a shared chunk, even for a direct visit.
export function widgetPlan(ast, code, flags) {
  const page = ast.program.body.find(item => item.type === 'ExportDefaultDeclaration')
  if (!page || ast.program.directives.length || !fn(page.declaration)) return
  const names = new Set(), order = [], imports = new Map(), parts = []
  for (const item of ast.program.body) {
    if (item === page || erased(item) || styles(item)) continue
    if (item.type === 'ImportDeclaration') {
      if (item.specifiers.some(spec => spec.local.name === 'undefined')) return
      if (!react(item) && !hydration(item)) {
        if (!importComponents(item,imports,names)) return
      }
    } else {
      const name = binding(item.declaration ?? item)
      if (!name || !component(name)) return
      names.add(name)
    }
    parts.push(code.slice(item.start,item.end))
  }
  if (!names.size || !staticView({ ...ast, program:{ ...ast.program, body:[page] } }, false,
    { ...flags, widgets:{names,order} }) || !order.length) return
  const body = parts.join('\n;\n')
  // Excluding the default declaration must not leave a dangling closure.
  // Reject indirect access and escaped identifiers conservatively.
  if (/\\u|\b(?:eval|__vesselHydrate)\b|\bimport\s*[.(]/.test(body) ||
      referencesPage(ast,page)) return
  return { body, order, imports }
}

// An imported island must come from a local, side-effect-free component
// module. Resolve the import through the actual browser graph first. No
// barrel files, custom runtimes or components with top-level effects.
function independentExports(code, path) {
  if (!code || !/\.[jt]sx$/.test(path) || /@jsx/i.test(code)) return
  let ast
  try { ast = parsePage(code,path) } catch { return }
  if (ast.program.directives.length) return
  const exposed = new Set()
  for (const item of ast.program.body) {
    if (erased(item) || styles(item) || react(item) || hydration(item)) continue
    if (item.type === 'ExportDefaultDeclaration' && fn(item.declaration)) {
      exposed.add('default')
      continue
    }
    const name = binding(item.declaration ?? item)
    if (!name || !component(name)) return
    if (item.type === 'ExportNamedDeclaration') exposed.add(name)
  }
  return exposed
}

export function widgetVerifier(inputs, sources, sdk) {
  const cache = new Map()
  function exportsOf(path) {
    if (!cache.has(path)) cache.set(path,
      !path.startsWith('../') && !path.includes('node_modules/') && standardInputs(inputs[path], new Map(), sdk)
        ? independentExports(sources.get(path),path) : undefined)
    return cache.get(path)
  }
  return (file,plan) => {
    if (!plan || !standardInputs(inputs[file], plan.imports, sdk)) return false
    for (const [specifier,bindings] of plan.imports) {
      const path = inputs[file].imports.find(item => item.original === specifier)?.path
      const exposed = path && exportsOf(path)
      if (!exposed || !bindings.every(name => exposed.has(name))) return false
    }
    return true
  }
}
