import { readdirSync, lstatSync, existsSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { createHash } from 'node:crypto'

export const hash = input => createHash('sha256').update(input).digest('hex').slice(0, 16)

// The experimental embedded runtime has a separate router baked into its host.
export function checkStandaloneRoutes(manifest) {
  const streamed = manifest.routes.find(route => route.stream)
  if (streamed) throw Error(`Streaming HTML in ${streamed.file} needs a Node.js runtime. Use npm run build and npm start.`)
  const upload = manifest.routes.find(route => route.browser?.multipart)
  if (upload) throw Error(`Multipart actions in ${upload.file} need a Node.js runtime. Use npm run build and npm start.`)
  if (manifest.routing || manifest.routes.some(route => route.special || route.pattern.includes('[...')))
    throw Error('Standalone executables do not support routing configuration, custom errors or catch-all routes yet. Use npm run build and npm start.')
}

const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0
const parameter = /^\[(\.\.\.)?([A-Za-z_][A-Za-z0-9_]*)\]$/
const signature = path => path.replace(/\[(\.\.\.)?[^/]*?\]/g, '[$1]')
const rank = segment => segment.startsWith('[...') ? 2 : segment.startsWith('[') ? 1 : 0

export function byPrecedence(a, b) {
  const aa = a.pattern.split('/'), bb = b.pattern.split('/')
  for (let i = 1; i < Math.min(aa.length, bb.length); i++) {
    const difference = rank(aa[i]) - rank(bb[i])
    if (difference) return difference
    if (!rank(aa[i]) && aa[i] !== bb[i]) return compare(aa[i], bb[i])
  }
  return aa.length - bb.length || compare(a.pattern, b.pattern)
}

function files(root, dir) {
  const results = []
  function visit(current) {
    if (lstatSync(current).isSymbolicLink())
      throw new Error(`${relative(root, current)} is a symlink. Copy source files into this project.`)
    for (const item of readdirSync(current, { withFileTypes: true })) {
      if (item.name.startsWith('.') || item.name === 'node_modules') continue
      const path = join(current, item.name)
      if (item.isSymbolicLink()) throw new Error(`${relative(root, path)} is a symlink. Copy files into ${dir}/ before building.`)
      if (item.isDirectory()) visit(path)
      if (item.isFile()) results.push(relative(root, path))
    }
  }
  if (existsSync(resolve(root, dir))) visit(resolve(root, dir))
  return results.sort()
}

export function discover(root) {
  const app = files(root, 'app')
  const layouts = new Set(app.filter(file => file.endsWith('/layout.tsx')))
  const names = new Map(), routes = []
  const reserve = (pattern, file) => {
    const key = signature(pattern)
    if (pattern === '/_bless' || pattern.startsWith('/_bless/'))
      throw new Error(`${file} uses the reserved /_bless prefix. Rename this directory.`)
    if (names.has(key)) throw new Error(
      `Ambiguous route ${key} in ${names.get(key)} and ${file}. Move one to a different literal path. Renaming a parameter does not distinguish URLs.`)
    names.set(key, file)
  }
  for (const file of app) {
    const parts = file.split('/')
    const leaf = parts.pop()
    const special = parts.length === 1 && (leaf === '404.tsx' || leaf === 'error.tsx') ? leaf.slice(0, -4) : null
    if (!special && leaf !== 'page.tsx' && leaf !== 'route.ts') continue
    const kind = leaf === 'route.ts' ? 'api' : 'page'
    const segments = parts.slice(1)
    const params = new Set()
    for (const [i, part] of segments.entries()) {
      const match = parameter.exec(part)
      if (match) {
        const [, rest, name] = match
        if (rest && i !== segments.length - 1)
          throw new Error(`Catch-all ${part} in ${file} must be the last segment. Move it to the end of the route.`)
        if (params.has(name)) throw new Error(`Duplicate parameter ${part} in ${file}. Give each parameter a unique name.`)
        params.add(name)
      } else if (!/^[A-Za-z0-9_~-][A-Za-z0-9._~-]*$/.test(part)) {
        throw new Error(`Invalid segment "${part}" in ${file}. Use a literal like records, a parameter like [slug], or a final [...slug].`)
      }
    }
    const pattern = special ? '/_bless/' + special : '/' + segments.join('/')
    if (!special) reserve(pattern, file)
    const ancestors = parts.map((_, i) => parts.slice(0, i + 1).join('/') + '/layout.tsx')
    routes.push({ id: 'r' + hash(file), file, kind, pattern, ...(special && { special }),
      layouts: kind === 'page' ? ancestors.filter(file => layouts.has(file)) : [] })
  }
  if (!routes.length) throw new Error('No routes found. Create app/page.tsx with a default React component, then try again.')
  const publicFiles = files(root, 'public').map(file => {
    const path = file.slice('public'.length)
    if (/[\x00-\x1f#?\\[\]]/.test(path)) throw new Error(`Rename ${file}. Public files cannot contain #, ?, brackets, controls or backslashes.`)
    reserve(path, file)
    return { path, file }
  })
  return { routes: routes.sort(byPrecedence), publicFiles }
}
