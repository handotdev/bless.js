import { existsSync, readFileSync, renameSync, writeFileSync, lstatSync, mkdirSync, readdirSync, linkSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { mime, nativeFile } from './assets.mjs'
import { pathname, serverRouter } from './match.mjs'
import { prepareRouting, routeRedirect } from './routing-config.mjs'

export function outputRoot(root, mode) {
  const out = join(root, '.bless')
  for (const path of [out, join(out, mode)]) {
    const info = lstatSync(path, { throwIfNoEntry:false })
    if (info?.isSymbolicLink()) throw new Error(`Use a local directory for ${path.slice(root.length + 1)}. Remove the symlink first.`)
    if (info && !info.isDirectory()) throw new Error(`Expected a directory at ${path.slice(root.length + 1)}.`)
    if (path === out && !info) mkdirSync(out, {mode:0o700,recursive:true})
  }
  return out
}

// A running listener must keep seeing its own graph after a successful build.
// The files are immutable. Hard links give each process a stable private view
// without duplicating the contents or leaving a release history to manage.
export function pinBuild(from, to, top = true) {
  mkdirSync(to, {mode:0o700})
  for (const item of readdirSync(from, {withFileTypes:true})) {
    const src = join(from,item.name), dest = join(to,item.name)
    if (item.isSymbolicLink()) throw new Error('Found a symlink in the build. Run bless build to create a clean release.')
    if (item.isDirectory()) pinBuild(src,dest,false)
    else if (item.isFile() && !(top && /^requests\.json(?:\.\d+)?$/.test(item.name))) {
      try { linkSync(src,dest) } catch (error) {
        if (!['EPERM','EACCES','EXDEV','EMLINK','ENOTSUP'].includes(error.code)) throw error
        copyFileSync(src,dest)
      }
    }
  }
}

export function pageTarget(path, routing) {
  const slash = routing?.trailingSlash === 'always' && path !== '/' && !/\.[^/]+$/.test(path)
  return path.split('/').map(encodeURIComponent).join('/') + (slash ? '/' : '')
}

// The manifest records only byte counts and route ownership. Never trust a
// page's file name, cache policy or media type from the build on disk.
export function prerenderFiles(manifest) {
  const result = []
  if (manifest.prerendered === undefined) return result
  const invalid = () => { throw Error('Invalid prerendered page in build manifest. Run bless build again.') }
  if (manifest.dev || !Array.isArray(manifest.prerendered) ||
      typeof manifest.id !== 'string' || !/^[0-9a-f]{16}$/.test(manifest.id)) invalid()
  const match = serverRouter(manifest.routes)
  const routing = prepareRouting(manifest.routing)
  const seen = new Set(manifest.assets.map(asset => asset.path))
  for (const [index,page] of manifest.prerendered.entries()) {
    const path = page?.path
    if (typeof path !== 'string' || !path.startsWith('/') || !path.isWellFormed() || seen.has(path)) invalid()
    const target = pageTarget(path,routing)
    const route = match(path)?.route
    if (target.length > 8192 || pathname(target) !== path || routeRedirect(routing,target,path) ||
        route?.prerender !== true || route.id !== page.route || route.kind !== 'page' ||
        route.stream || route.browser?.action || route.seconds) invalid()
    seen.add(path)
    for (const format of ['html','json']) {
      const { bytes, gzip } = page[format] ?? {}
      if (!Number.isSafeInteger(bytes) || bytes < 1 ||
          (gzip !== undefined && (!Number.isSafeInteger(gzip) || gzip < 1 || gzip >= bytes))) invalid()
      const file = 'prerender/' + index + '.' + format
      result.push({ kind:'prerender', path:format + ':' + target, original:path, target, format, route:route.id,
        file, type:mime(file), cache:'private, no-store', bytes, gzip, compressed:gzip && file + '.bless-gzip' })
    }
  }
  return result
}

export function readBuild(directory) {
  const file = join(directory, 'manifest.json')
  if (!existsSync(file)) throw new Error('No production build here. Run bless build from your app directory first.')
  if (!lstatSync(file).isFile()) throw new Error('Expected a regular build manifest.')
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  if (manifest.version !== 1) throw new Error('This build uses a different Bless version. Run bless build again.')
  // Validate references before either the native asset table or the JS
  // renderer can use them. A release must keep each file in its own tree.
  function checkFile(file, root) {
    if (typeof file !== 'string' || !file.startsWith(root + '/') || /[\\\x00-\x1f\x7f]/.test(file) ||
        file.split('/').some(part => !part || part === '.' || part === '..'))
      throw new Error('Invalid ' + root + ' file in build manifest. Run bless build again.')
  }
  for (const asset of manifest.assets) {
    if (asset.kind !== 'public' && asset.kind !== 'asset') throw new Error('Unknown asset kind in build manifest.')
    checkFile(asset.file, asset.kind === 'public' ? 'public' : 'client')
    if (asset.compressed != null && asset.compressed !== asset.file + '.bless-gzip')
      throw new Error('Invalid compressed file in build manifest.')
  }
  for (const route of manifest.routes) {
    if (manifest.dev && route.pending) continue
    for (const module of route.server) checkFile(module, 'server')
  }
  if (manifest.prerendered !== undefined)
    Object.defineProperty(manifest, 'pageFiles', { value:prerenderFiles(manifest) })
  return manifest
}

// The private TSV contains no JS module paths. The bundled listener matches
// terminal catch-alls in manifest order. Only misses need the renderer to
// check custom 404s, redirects and slash policy.
export function writeNativeRoutes(file, directory, manifest, prior) {
  const routing = prepareRouting(manifest.routing)
  const fallback = routing || manifest.routes.some(r => r.special === '404')
  const lines = []
  for (const route of manifest.routes) {
    if (route.special) continue
    lines.push([route.id, route.kind, route.pattern])
  }
  if (fallback) {
    if (!manifest.routes.some(r => r.pattern === '/')) lines.push(['__router', 'page', '/'])
    lines.push(['__router', 'page', '/[...path]'])
  }
  // Resolve literal sources through the ordinary router so precedence,
  // parameter substitution and redirect-cycle checks have just one owner.
  const redirects = new Map()
  function fixedRedirect(path, target) {
    const result = routeRedirect(routing,target,path)
    if (!result) return false
    if (manifest.id && result.location.length <= 8192)
      redirects.set(path,['__redirect','redirect',path,target,manifest.id,String(result.status),
        result.location,JSON.stringify({redirect:result.location})])
    return true
  }
  if (!manifest.dev) for (const {source} of routing?.redirects ?? []) {
    if (!source.includes('[')) fixedRedirect(source, pageTarget(source,routing))
  }
  if (manifest.dev) lines.push(['__dev', 'dev', '/_bless/dev'], ['__assets', 'asset', '/_bless/*'])
  for (const asset of manifest.assets) {
    if (manifest.dev && asset.kind === 'asset') continue
    const line = [asset.kind === 'asset' ? '__assets' : '__public', asset.kind, asset.path]
    const configured = routing && asset.kind === 'public'
    const target = configured && pageTarget(asset.path,routing)
    if (!manifest.dev && (!configured || (asset.digest && !fixedRedirect(asset.path,target)))) {
      const raw = join(directory, asset.file)
      const zipped = asset.compressed ? join(directory, asset.compressed) : ''
      line.push(raw, asset.type, asset.cache)
      if (asset.kind === 'asset' || asset.digest)
        line.push(zipped, ...nativeFile(asset, raw, zipped))
      else if (zipped) line.push(zipped)
      if (configured && routing.trailingSlash !== 'ignore') line.push(target)
    }
    lines.push(line)
  }
  if (manifest.prerendered || redirects.size) {
    // A separated section keeps these files out of route matching. In
    // particular, an unlisted dynamic parameter must keep working normally.
    lines.push(['__pages','section','/prerender'])
    for (const redirect of redirects.values()) lines.push(redirect)
    for (const entry of manifest.pageFiles ?? prerenderFiles(manifest)) {
      const raw = join(directory,entry.file)
      const zipped = entry.compressed ? join(directory,entry.compressed) : ''
      lines.push([entry.route,'prerender',entry.original,raw,entry.type,entry.cache,zipped,
        ...nativeFile(entry,raw,zipped),entry.target,manifest.id,entry.format])
    }
  }
  if (lines.some(line => line.some(column => /[\t\r\n]/.test(column))))
    throw new Error('Native manifest paths cannot contain tab or newline characters.')
  const text = lines.map(line => line.join('\t')).join('\n') + '\n'
  if (prior === text) return prior
  writeFileSync(file + '.next', text, { mode: 0o600 })
  renameSync(file + '.next', file)
  return manifest.dev ? text : undefined
}
