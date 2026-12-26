import { existsSync, readFileSync, renameSync, writeFileSync, lstatSync, mkdirSync, readdirSync, linkSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { nativePublicFile } from './assets.mjs'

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
  return manifest
}

// The private TSV contains no JS module paths. Only literal prebuilt public
// files can be served directly by the native listener.
export function writeNativeRoutes(file, directory, manifest, prior) {
  const catchAll = manifest.routes.some(r => r.pattern.includes('[...'))
  const fallback = catchAll || manifest.routing || manifest.routes.some(r => r.special === '404')
  const lines = []
  for (const route of manifest.routes) {
    if (route.special) continue
    // Older listeners treat [...slug] as a single segment. A competing
    // dynamic route might win incorrectly, so JS must recheck either winner.
    const id = catchAll && route.pattern.includes('[') ? '__router' : route.id
    lines.push([id, route.kind, route.pattern])
  }
  if (fallback) {
    if (!manifest.routes.some(r => r.pattern === '/')) lines.push(['__router', 'page', '/'])
    // Current source accepts the first row for any depth. The remaining
    // rows let already-distributed, fixed-depth listeners forward misses.
    lines.push(['__router', 'page', '/[...path]'])
    let pattern = '/[p0]'
    for (let i = 1; i < 128; i++) {
      pattern += '/[p' + i + ']'
      lines.push(['__router', 'page', pattern])
    }
  }
  if (manifest.dev) lines.push(['__dev', 'dev', '/_bless/dev'], ['__assets', 'asset', '/_bless/*'])
  for (const asset of manifest.assets) {
    if (manifest.dev && asset.kind === 'asset') continue
    const line = [asset.kind === 'asset' ? '__assets' : '__public', asset.kind, asset.path]
    // A direct reply would bypass configured redirects and slash handling.
    if (!manifest.dev && !(manifest.routing && asset.kind === 'public') && asset.bytes <= 2 * 1024 * 1024) {
      const raw = join(directory, asset.file)
      const zipped = asset.compressed ? join(directory, asset.compressed) : ''
      line.push(raw, asset.type, asset.cache)
      if (asset.kind === 'public' && asset.digest)
        line.push(zipped, ...nativePublicFile(asset, raw, zipped))
      else if (zipped) line.push(zipped)
    }
    lines.push(line)
  }
  if (lines.some(line => line.some(column => /[\t\r\n]/.test(column))))
    throw new Error('Native manifest paths cannot contain tab or newline characters.')
  const text = lines.map(line => line.join('\t')).join('\n') + '\n'
  if (prior === text) return prior
  writeFileSync(file + '.next', text, { mode: 0o600 })
  renameSync(file + '.next', file)
  return manifest.dev ? text : undefined
}
