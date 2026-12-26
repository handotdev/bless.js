import { createRequire } from 'node:module'
import { parse } from '@babel/parser'

const require = createRequire(import.meta.url)
let visit
export function loadTraversal() {
  return visit ??= require('@babel/traverse').default
}

const reserved = new Set(['load', 'action', 'multipart', 'stream', 'cache', 'generateStaticParams', 'prerender'])
const flags = new Set(['multipart', 'stream'])
const nameOf = node => node?.name ?? node?.value

// A loader with no parameter or a closed destructuring pattern cannot
// observe the request through its signature. Leave indirect access via
// arguments, eval or escaped identifiers on the normal path. Only direct,
// immutable exports qualify. Re-exports and wrappers may use any context.
function omitsRequest(fn, source, binding) {
  if (!binding?.constant || !['FunctionDeclaration','FunctionExpression','ArrowFunctionExpression'].includes(fn?.type)
      || fn.generator || /arguments|eval|\\u/.test(source)) return false
  if (!fn.params.length) return true
  const [input] = fn.params
  return fn.params.length === 1 && input.type === 'ObjectPattern' &&
    input.properties.every(p => p.type === 'ObjectProperty' && !p.computed && ['params','headers'].includes(nameOf(p.key)))
}

// Inspect the actual bundled entry so sharing a chunk, changing an export
// or applying a wrapper cannot silently change which function we call.
// API handlers receive (request, context). A parameter with a default or
// pattern can observe its input even if the body never reads the binding.
export function omitsGetRequest(source) {
  if (/arguments|eval|\\u/.test(source)) return false
  try {
    const ast = parse(source, { sourceType:'module', plugins:['importAttributes'], attachComment:false })
    let local
    for (const statement of ast.program.body) {
      if (statement.type !== 'ExportNamedDeclaration' || statement.source) continue
      for (const specifier of statement.specifiers)
        if (nameOf(specifier.exported) === 'GET') local = specifier.local.name
    }
    if (!local) return false
    let binding
    loadTraversal()(ast, { Program(path) { binding = path.scope.getBinding(local); path.stop() } })
    if (!binding?.constant) return false
    let fn = binding.path
    if (fn.isVariableDeclarator() && fn.get('id').isIdentifier()) fn = fn.get('init')
    if (!fn.isFunction() || fn.node.generator) return false
    const first = fn.node.params[0]
    if (!first) return true
    if (first.type !== 'Identifier') return false
    const arg = fn.scope.getOwnBinding(first.name)
    return arg?.identifier === first && arg.constant && !arg.referenced
  } catch {
    // Unsupported syntax only disables this optional optimization.
    return false
  }
}

function reservedBinding(pattern) {
  if (!pattern) return false
  switch (pattern.type) {
    case 'Identifier': return reserved.has(pattern.name)
    case 'AssignmentPattern': return reservedBinding(pattern.left)
    case 'RestElement': return reservedBinding(pattern.argument)
    case 'ObjectPattern': return pattern.properties.some(p => reservedBinding(p.type === 'RestElement' ? p : p.value))
    case 'ArrayPattern': return pattern.elements.some(reservedBinding)
    default: return false
  }
}
const erasedType = path => {
  for (let at = path; at.parentPath; at = at.parentPath) {
    const parent = at.parentPath
    if (!parent.type.startsWith('TS')) continue
    // Some TypeScript constructs emit JavaScript. Walk all the way through an
    // initializer to its owner. A true annotation still erases the reference
    // before we reach the surrounding enum, namespace or constructor.
    if (parent.node.declare) return true
    if (at.key === 'expression' && ['TSAsExpression', 'TSSatisfiesExpression',
      'TSNonNullExpression', 'TSTypeAssertion', 'TSInstantiationExpression'].includes(parent.type)) continue
    if (parent.type === 'TSEnumMember' && at.key === 'initializer') continue
    if (parent.type === 'TSParameterProperty' && at.key === 'parameter') continue
    if (['TSEnumDeclaration','TSEnumBody','TSModuleDeclaration','TSModuleBlock'].includes(parent.type)) continue
    return true
  }
  return false
}

function closure(roots, edges) {
  const reached = new Set(roots)
  for (const node of reached) for (const target of edges.get(node) ?? []) reached.add(target)
  return reached
}

export function parsePage(source, filename) {
  return parse(source, { sourceType: 'module', sourceFilename: filename,
    plugins: ['typescript', 'jsx', 'importAttributes'], attachComment: false })
}

// Only compile-time constants. Keep SSR, hydration and standalone in sync
// without reading the shell environment or creating an `env` object.
export function buildModeDefines(dev) {
  const mode = JSON.stringify(dev ? 'development' : 'production')
  return {
    'process.env.NODE_ENV': mode,
    'import.meta.env.MODE': mode,
    'import.meta.env.DEV': String(dev),
    'import.meta.env.PROD': String(!dev)
  }
}
const browserDefines = buildModeDefines(false)

// Inspect the client side *after* removing loader bindings. Other values
// must be selected on the server.
export function checkBrowserGlobals(source, filename) {
  if (!/\bprocess\b|\benv\b|\\u/.test(source)) return
  const plugins = ['typescript', 'importAttributes']
  if (!/\.[cm]?ts$/.test(filename)) plugins.push('jsx')
  const ast = parse(source, { sourceType: 'unambiguous', sourceFilename: filename,
    plugins, attachComment: false })
  function bound(path, name) {
    const binding = path.scope.getBinding(name)
    return binding && !binding.path.find(p => p.node.declare || p.node.importKind === 'type')
  }
  const field = node => {
    if (node?.type !== 'MemberExpression' && node?.type !== 'OptionalMemberExpression') return
    return node.computed ? node.property.value : node.property.name
  }
  function fail(path) {
    if (erasedType(path)) return
    const { line, column } = path.node.loc.start
    throw new Error(`${filename}:${line}:${column + 1} - Server environment access in browser code. Read private settings in load() or a route.ts handler and return only public data. For build mode, use process.env.NODE_ENV, import.meta.env.MODE, import.meta.env.DEV or import.meta.env.PROD.`)
  }
  const traverse = loadTraversal()
  traverse(ast, {
    ReferencedIdentifier(path) {
      if (path.node.name !== 'process' || bound(path, 'process')) return
      const parent = path.parentPath
      if (parent.isUnaryExpression({ operator: 'typeof' })) return
      if (parent.node.object === path.node && field(parent.node) === 'env' &&
          parent.parentPath.node.object === parent.node && field(parent.parentPath.node) === 'NODE_ENV') return
      fail(path)
    },
    'MemberExpression|OptionalMemberExpression'(path) {
      const object = path.node.object
      if (object.type === 'MetaProperty' && object.meta.name === 'import' && field(path.node) === 'env') {
        const parent = path.parentPath.node
        if (parent.object === path.node && Object.hasOwn(browserDefines, 'import.meta.env.' + field(parent))) return
        fail(path)
      }
      if (object.type === 'Identifier' && object.name === 'globalThis' && field(path.node) === 'process' &&
          !bound(path, 'globalThis')) fail(path)
    }
  })
}

// A component extracted separately cannot close over the default page.
// Look up the actual binding so aliases like SaveStory next to Story work.
export function referencesPage(ast, page) {
  const name = page.declaration.id?.name
  if (!name) return false
  const traverse = loadTraversal()
  let used = false
  traverse(ast, { Program(path) {
    const binding = path.scope.getBinding(name)
    used = !!binding?.referencePaths.some(ref =>
      ref.node !== page && !ref.findParent(parent => parent.node === page) && !erasedType(ref))
    path.stop()
  } })
  return used
}

// Split before esbuild resolves any page imports. Binding identity matters here:
// a shadowed parameter called "load" must never pull a server import into a chunk.
export function splitPage(source, filename = 'page.tsx', ast = parsePage(source, filename)) {
  // With no named exports there are no server roots. Avoid building a lexical
  // scope graph for default-only pages, even if they contain interactive JSX.
  if (!ast.program.body.some(s => s.type === 'ExportNamedDeclaration' || s.type === 'ExportAllDeclaration'))
    return { code:source, exports:[], seconds:undefined }
  const traverse = loadTraversal()
  const fail = (node, reason) => {
    const { line, column } = node.loc.start
    const error = new Error(`${filename}:${line}:${column + 1} - ${reason}`)
    error.location = { line, column }
    throw error
  }
  const serverRoots = new Set(), clientRoots = new Set(), edges = new Map()
  const exported = new Set(), units = new Set(), remove = new Set(), edits = []
  let bindings, seconds, prerender, omitRequest
  traverse(ast, { Program(path) { bindings = path.scope.bindings; path.stop() } })
  const bindingNode = name => bindings[name]?.path.node
  for (const statement of ast.program.body) {
    if (statement.type === 'ExportAllDeclaration' && statement.exportKind !== 'type')
      fail(statement, 'A page cannot use export *. Name load, action and the browser exports separately.')
    const named = statement.type === 'ExportNamedDeclaration'
    const decl = statement.declaration ?? statement
    if (named && !decl.declare && ['TSEnumDeclaration','TSModuleDeclaration'].includes(decl.type) && reserved.has(nameOf(decl.id)))
      fail(decl,'Use an exported load function, an action function or a literal cache policy. Keep enums and namespaces under a different name.')
    if (decl.type === 'ImportDeclaration') {
      for (const item of decl.specifiers) units.add(item)
    } else if (decl.type === 'VariableDeclaration') {
      for (const item of decl.declarations) {
        units.add(item)
        if (named && item.id.type !== 'Identifier' && reservedBinding(item.id))
          fail(item, 'Declare load and cache directly, outside destructuring. Use export const load = async () => ... and declare action() and static exports separately.')
        if (named && item.id.type === 'Identifier' && reserved.has(item.id.name)) {
          exported.add(item.id.name)
          serverRoots.add(item)
          if (item.id.name === 'load' && decl.kind === 'const')
            omitRequest = omitsRequest(item.init, source, bindings.load)
          if (item.id.name === 'prerender' && decl.kind === 'const') {
            let value = item.init
            while (['TSAsExpression','TSSatisfiesExpression'].includes(value?.type)) value = value.expression
            prerender = value?.type === 'BooleanLiteral' && value.value === true
          }
          if (flags.has(item.id.name) && (decl.kind !== 'const' || item.init?.value !== true))
            fail(item, `Declare export const ${item.id.name} = true directly in this page.`)
          if (item.id.name === 'action' && (decl.kind !== 'const' ||
              !['FunctionExpression', 'ArrowFunctionExpression', 'Identifier'].includes(item.init?.type) || item.init.generator))
            fail(item, 'Declare export async function action(context) or export const action = ... with a function.')
          if (item.id.name === 'cache') {
            let value = item.init
            while (['TSAsExpression','TSSatisfiesExpression'].includes(value?.type)) value = value.expression
            const [rule, ...rest] = value?.properties ?? []
            const number = rule?.value?.value
            if (decl.kind !== 'const' || nameOf(rule?.key) !== 'seconds' || rule.computed || rest.length ||
                !Number.isSafeInteger(number) || number < 1 || number > 86400) {
              fail(item, 'Use export const cache = { seconds: 60 } with an integer from 1 to 86400.')
            }
            seconds = number
          }
        } else if (named) clientRoots.add(item)
      }
    } else if (['FunctionDeclaration', 'ClassDeclaration'].includes(decl.type)) {
      units.add(decl)
      if (named && reserved.has(decl.id?.name)) {
        if (flags.has(decl.id.name)) fail(decl, `Declare export const ${decl.id.name} = true directly in this page.`)
        if (decl.id.name === 'cache') fail(decl,'Declare export const cache = { seconds: 60 } directly in this page.')
        if (decl.id.name === 'action' && (decl.type !== 'FunctionDeclaration' || decl.generator))
          fail(decl, 'Declare action as a function that handles form submissions.')
        if (decl.type === 'ClassDeclaration') fail(decl,'Use an exported load function for data, with a default React component.')
        exported.add(decl.id.name)
        serverRoots.add(decl)
        if (decl.id.name === 'load') omitRequest = omitsRequest(decl, source, bindings.load)
      } else if (named || statement.type === 'ExportDefaultDeclaration') clientRoots.add(decl)
    }
    if (named) for (const item of statement.specifiers ?? []) {
      if (item.exportKind === 'type' || statement.exportKind === 'type') continue
      const name = nameOf(item.exported)
      if (reserved.has(name)) {
        if (flags.has(name)) fail(item, `Declare export const ${name} = true directly in this page.`)
        if (name === 'cache') fail(item, 'Declare export const cache = { seconds: 60 } directly in this page.')
        exported.add(name)
        remove.add(item)
        if (!statement.source) {
          const local = bindingNode(nameOf(item.local))
          if (!local) fail(item,'Bind load to a local function or re-export it directly from a server module.')
          serverRoots.add(local)
        }
      } else if (!statement.source) clientRoots.add(bindingNode(nameOf(item.local)))
    }
  }
  for (const binding of Object.values(bindings)) {
    const target = binding.path.node
    if (!units.has(target)) continue
    for (const ref of [...binding.referencePaths, ...binding.constantViolations]) {
      if (ref.isExportNamedDeclaration() || ref.isExportDefaultDeclaration() || erasedType(ref)) continue
      if (ref.parentPath?.isExportSpecifier()) continue
      const owner = ref.findParent(p => units.has(p.node))?.node
      if (owner) {
        if (!edges.has(owner)) edges.set(owner, new Set())
        edges.get(owner).add(target)
      } else clientRoots.add(target)
    }
  }

  const server = closure(serverRoots, edges)
  // Keep top-level statements, explicit browser exports, shared helpers, and
  // side effects that have no connection to a server root.
  for (const node of units) if (!server.has(node)) clientRoots.add(node)
  const client = closure(clientRoots, edges)
  for (const node of server) {
    if (client.has(node) && serverRoots.has(node)) {
      if (exported.has('action')) fail(node, 'A browser expression uses a server export. Use <form method="post"> for action() and read the result through page props.')
      fail(node, 'A browser expression uses load, cache, prerender or generateStaticParams. Read the result from PageProps data instead.')
    }
    if (!client.has(node)) remove.add(node)
  }

  function edit(node, replacement = '') {
    const lines = source.slice(node.start, node.end).split('\n').length - replacement.split('\n').length
    edits.push([node.start, node.end, replacement + '\n'.repeat(Math.max(0, lines))])
  }
  const raw = node => source.slice(node.start, node.end)
  for (const statement of ast.program.body) {
    const decl = statement.declaration ?? statement
    if (remove.has(decl)) { edit(statement); continue }
    if (decl.type === 'VariableDeclaration' && decl.declarations.some(d => remove.has(d))) {
      const kept = decl.declarations.filter(d => !remove.has(d))
      edit(statement, kept.length ? source.slice(statement.start, decl.declarations[0].start) + kept.map(raw).join(', ') + ';' : '')
    } else if (statement.specifiers?.some(d => remove.has(d))) {
      const kept = statement.specifiers.filter(d => !remove.has(d))
      // With verbatimModuleSyntax, an inline type specifier can leave a
      // runtime import {} after the last server value has been removed.
      if (kept.every(d => d.importKind === 'type' || d.exportKind === 'type')) { edit(statement); continue }
      const prefix = kept.filter(d => !['ImportSpecifier', 'ExportSpecifier'].includes(d.type)).map(raw)
      const named = kept.filter(d => ['ImportSpecifier', 'ExportSpecifier'].includes(d.type)).map(raw)
      if (named.length) prefix.push(`{ ${named.join(', ')} }`)
      const suffix = statement.source ? ' from ' + source.slice(statement.source.start, statement.end) : ';'
      edit(statement, (statement.type === 'ImportDeclaration' ? 'import ' : 'export ') + prefix.join(', ') + suffix)
    }
  }
  let code = source
  for (const [start, end, text] of edits.reverse()) code = code.slice(0, start) + text + code.slice(end)
  if (seconds && !exported.has('load')) fail(ast.program, 'A cache policy needs an exported load function.')
  if (exported.has('multipart') && !exported.has('action')) fail(ast.program, 'A multipart form needs an exported action function.')
  return { code, exports: [...exported], seconds, ...(prerender && { prerender:true }), ...(omitRequest && { omitRequest:true }) }
}
