import { lstatSync, readFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { join } from 'node:path'
import { parse } from '@babel/parser'
import traverseModule from '@babel/traverse'

const traverse = traverseModule.default
export const shims = new Map([
  ['crypto',['randomBytes','randomUUID']], ['fs',['mkdirSync']], ['fs/promises',['readFile']],
  ['path',['dirname']], ['sqlite',['DatabaseSync']], ['timers/promises',['setTimeout']]
])
const textPath = /^(?:app|lib|public|content|data)\/.+\.(?:json|txt|csv|md|css|[jt]sx?|svg)$/
const maxText = 4 * 1024 * 1024

// A literal read is an explicit packaging instruction, not a host FS shim.
// Reject unsafe paths before reading data, including symlinked parents.
function readText(root, name) {
  const normalized = name.replace(/^\.\//,'')
  const parts = normalized.split('/')
  if (!textPath.test(normalized) || /[\x00-\x1f\\]/.test(name) ||
      parts.some(part => !part || part[0] === '.' || part === 'node_modules'))
    throw Error(`Cannot package "${name}". Use a plain relative text path under app/, lib/, public/, content/ or data/.`)
  const file = join(root,normalized)
  let path = root, stat
  for (const part of parts) {
    path = join(path,part)
    stat = lstatSync(path, { throwIfNoEntry:false })
    if (!stat || stat.isSymbolicLink() || (!stat.isDirectory() && path !== file))
      throw Error(`Missing or symlinked standalone input "${name}". Copy a regular file into the project.`)
  }
  if (!stat.isFile() || stat.size > maxText) throw Error(`Expected a regular UTF-8 file up to 4 MiB for "${name}".`)
  try { return new TextDecoder('utf-8', { fatal:true, ignoreBOM:true }).decode(readFileSync(path)) }
  catch { throw Error(`Cannot read "${name}" as UTF-8 text.`) }
}

function literal(node) {
  if (node?.type === 'StringLiteral') return node.value
  if (node?.type === 'TemplateLiteral' && !node.expressions.length) return node.quasis[0].value.cooked
}

function inspectImport(path, root, file, files) {
  const {source,specifiers,importKind,exportKind} = path.node
  if (!source || importKind === 'type' || exportKind === 'type') return
  const specifier = source.value
  const name = specifier.replace(/^node:/,'')
  if (!shims.has(name) || !(isBuiltin(specifier) || specifier.startsWith('node:'))) return
  const allowed = shims.get(name)
  if (name === 'fs/promises' && !path.isImportDeclaration() &&
      (!specifiers || specifiers.some(s=>s.exportKind !== 'type')))
    throw Error('Import readFile directly where it is called so Bless can include the literal input.')
  for (const item of specifiers ?? []) {
    if (item.importKind === 'type' || item.exportKind === 'type') continue
    const imported = item.imported ?? (item.type === 'ExportSpecifier' ? item.local : null)
    const key = imported?.name ?? imported?.value
    if (!allowed.includes(key))
      throw Error(`Unsupported ${key ?? 'default or namespace'} import from "${specifier}". Use named imports for ${allowed.join(', ')}.`)
    if (name !== 'fs/promises') continue
    for (const reference of path.scope.getBinding(item.local.name).referencePaths) {
      if (!file.startsWith(root+'/') || file.slice(root.length).includes('/node_modules/'))
        throw Error('Only project code can package a text file. Read it in the app and pass the value to this dependency.')
      const call = reference.parentPath
      const args = call.node.arguments ?? []
      const name = literal(args[0])
      if (!call.isCallExpression() || reference.key !== 'callee' || args.length !== 2 ||
          !name || !/^utf-?8$/i.test(literal(args[1])))
        throw Error('Use readFile("lib/records.json", "utf8") with two literal strings so Bless can include the file.')
      if (!files.has(name)) files.set(name, readText(root,name))
    }
  }
}

const property = node => node.computed ? literal(node.property) : node.property.name
const member = path => path.isMemberExpression() || path.isOptionalMemberExpression()

function checkGlobal(path, name, source) {
  const parent = path.parentPath
  if (parent.isUnaryExpression({operator:'typeof'})) return
  if (name === '__dirname' || name === '__filename')
    throw Error(`Unsupported ${name}. Package data with a literal readFile call or a JSON import.`)
  if (!member(parent) || path.key !== 'object') return
  const key = property(parent.node)
  if (name === 'module' && key !== 'require') return
  if (name === 'require' || name === 'module')
    throw Error(`${name}.${key ?? '[computed]'} needs a Node module loader. Use a literal import instead.`)
  if (name === 'globalThis' || name === 'global') {
    if (key === 'process' || key === 'Buffer') checkGlobal(parent,key,source)
    return
  }
  if (name === 'process' && (key === 'env' || key === 'pid')) return
  if (name === 'Buffer' && key === 'byteLength') return
  // Portable packages often feature-test optional Node APIs before use.
  if (parent.parentPath.isUnaryExpression({operator:'typeof'})) return
  const guard = path.findParent(p=>p.isIfStatement() || p.isConditionalExpression())?.node.test
  if (guard && key && source.slice(guard.start,guard.end).includes(`typeof ${name}.${key}`)) return
  if (path.findParent(p=>p.isLogicalExpression({operator:'&&'}) &&
      source.slice(p.node.left.start,p.node.left.end).includes('typeof '+name))) return
  const fix = name === 'Buffer' ? 'Use TextEncoder or Uint8Array.' : 'Use process.env for runtime settings.'
  throw Error(`Unsupported ${name}.${key ?? '[computed]'}. ${fix}`)
}

// esbuild can turn import("./" + id) into an implicit filesystem glob.
// Require a closed module graph before resolution. Let common static imports
// go straight to esbuild instead of parsing every application module twice.
const dynamic = /\b(?:import|require)\s*(?:\/[*/]|\((?!\s*(?:"[^"\\]*"|'[^'\\]*')\s*\)))/
const nodeImports = /["'](?:node:|(?:fs(?:\/promises)?|crypto|path|timers\/promises)["'])|\bfrom\s*["'][^'"\n]*\\/
const nodeGlobals = /\b(?:__dirname|__filename|Buffer)\b|\b(?:process|require|module)\s*(?:\??\.(?!env\b|pid\b|exports\b)|\[)/
export function inspectSource(root, path, source, files) {
  if (!dynamic.test(source) && !nodeGlobals.test(source) &&
      !(/\b(?:import|export)\b/.test(source) && nodeImports.test(source))) return
  const plugins = []
  if (/\.[cm]?tsx?$/.test(path)) plugins.push('typescript')
  if (/\.[cm]?[jt]sx$/.test(path)) plugins.push('jsx')
  const ast = parse(source, {plugins,sourceType:'unambiguous',allowReturnOutsideFunction:true,attachComment:false})
  traverse(ast, {
    'ImportDeclaration|ExportNamedDeclaration|ExportAllDeclaration'(p) { inspectImport(p,root,path,files) },
    CallExpression(p) {
      const callee = p.node.callee
      if (callee.type !== 'Import' &&
          !(callee.type === 'Identifier' && callee.name === 'require' && !p.scope.getBinding('require'))) return
      if (literal(p.node.arguments[0]) == null)
        throw Error(`Line ${p.node.loc.start.line} uses a dynamic module path. Replace it with a map of literal import() calls.`)
    },
    ReferencedIdentifier(p) {
      const name = p.node.name
      if (!['__dirname','__filename','process','Buffer','globalThis','global','require','module'].includes(name) || p.scope.getBinding(name)) return
      checkGlobal(p,name,source)
    }
  })
}
