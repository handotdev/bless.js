import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export function readBuild(directory) {
  const file = join(directory, 'manifest.json')
  if (!existsSync(file)) throw new Error('No production build here. Run bless build from your app directory first.')
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  if (manifest.version !== 1) throw new Error('This build uses a different Bless version. Run bless build again.')
  return manifest
}

// The private TSV contains no JS module paths. Only literal prebuilt public
// files can be served directly by the native listener.
export function writeNativeRoutes(file, directory, manifest) {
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
  writeFileSync(file + '.next', lines.map(line => line.join('\t')).join('\n') + '\n', { mode: 0o600 })
  renameSync(file + '.next', file)
}
