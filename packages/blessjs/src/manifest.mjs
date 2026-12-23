import { existsSync, readFileSync, renameSync, writeFileSync, lstatSync, mkdirSync, readdirSync, linkSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'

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
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  if (manifest.version !== 1) throw new Error('This build uses a different Bless version. Run bless build again.')
  return manifest
}

// The private TSV contains no JS module paths. Only literal prebuilt public
// files can be served directly by the native listener.
export function writeNativeRoutes(file, directory, manifest, prior) {
  const lines = manifest.routes.map(r => [r.id, r.kind, r.pattern])
  if (manifest.dev) lines.push(['__dev', 'dev', '/_bless/dev'], ['__assets', 'asset', '/_bless/*'])
  for (const asset of manifest.assets) {
    if (manifest.dev && asset.kind === 'asset') continue
    const line = [asset.kind === 'asset' ? '__assets' : '__public', asset.kind, asset.path]
    if (!manifest.dev && asset.bytes <= 2 * 1024 * 1024) {
      line.push(join(directory, asset.file), asset.type, asset.cache)
      if (asset.compressed) line.push(join(directory, asset.compressed))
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
