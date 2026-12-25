import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sourceFile } from '../../standalone/vessel/product.mjs'

// The registry and the local generator start from a checksum-verified SDK.
// Stage the same framework sources that the workspace tests exercise, only
// adapting the public product name. Keep the original native ABI and assets.
export const frameworkFiles = [
  'assets.mjs', 'build.mjs', 'cache.mjs', 'client.mjs', 'compile-plugins.mjs',
  'dev.mjs', 'dev-browser-issue.mjs', 'dev-diagnostics.mjs', 'dev-issues.mjs',
  'dev-outputs.mjs', 'dev-overlay.mjs', 'dev-overlay-styles.mjs', 'explain.mjs',
  'document.mjs', 'export.mjs', 'footprint.mjs', 'index.d.ts', 'origin.mjs', 'responses.mjs',
  'serialize.mjs', 'standalone/bundle.mjs', 'standalone/renderer.mjs', 'standalone/shared-cache.mjs',
  'manifest.mjs', 'match.mjs', 'routes.mjs', 'routing-config.mjs', 'runtime.mjs', 'serve.mjs', 'split.mjs', 'trace.mjs'
]

export function stageFramework(sdk) {
  const { name } = JSON.parse(readFileSync(join(sdk, 'package.json'), 'utf8'))
  if (!['vesseljs','vessel-react'].includes(name)) throw Error('Unrecognized Vessel SDK package.')
  for (const file of frameworkFiles) {
    const dest = join(sdk, 'src', file)
    let code = readFileSync(join(import.meta.dirname, '../../packages/blessjs/src', file), 'utf8')
    if (file === 'build.mjs') {
      // Retain the release SDK's parallel standalone linker and publish step.
      const marker = 'export async function buildApp('
      const release = readFileSync(dest, 'utf8')
      if (!code.includes(marker) || !release.includes(marker)) throw Error('Review the Vessel build entry point.')
      code = code.slice(0, code.indexOf(marker)) + release.slice(release.indexOf(marker))
      code = code.replaceAll('.bless-gzip', '.vessel-gzip')
    }
    if (file === 'compile-plugins.mjs' || file === 'footprint.mjs') code = code.replaceAll("'blessjs/", "'" + name + "/")
      .replaceAll("'blessjs'", "'" + name + "'")
    // Keep the same public names, navigation types and embedded renderer
    // optimizations as the archived SDK when replacing its source modules.
    if (['assets.mjs', 'manifest.mjs', 'origin.mjs', 'responses.mjs', 'serve.mjs', 'explain.mjs',
      'standalone/bundle.mjs', 'standalone/renderer.mjs'].includes(file))
      code = sourceFile('src/' + file, code)
    if (file === 'runtime.mjs') code = code.replace('Bless ·', 'Vessel ·')
    if (file === 'client.mjs') code = code.replace("'Bless'", "'Vessel'")
      .replace('application/vnd.bless+json', 'application/vnd.vessel+json')
    writeFileSync(dest, code)
  }
}
