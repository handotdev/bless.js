import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { sourceFile } from '../../standalone/vessel/product.mjs'

// The registry and the local generator start from a checksum-verified SDK.
// Stage the same framework sources that the workspace tests exercise, only
// adapting the public product name. Keep the original native ABI and assets.
export const frameworkFiles = [
  'delivery.mjs', 'widget-plan.mjs', 'widget-server.mjs', 'widget-client.mjs',
  'action.mjs', 'form-page.mjs', 'tree.mjs', 'explain.mjs', 'static-view.mjs',
  'assets.mjs', 'build.mjs', 'cache.mjs', 'client.mjs', 'compile-plugins.mjs',
  'dev.mjs', 'document.mjs', 'export.mjs', 'index.d.ts', 'origin.mjs', 'responses.mjs',
  'serialize.mjs', 'standalone/bundle.mjs', 'standalone/renderer.mjs', 'standalone/shared-cache.mjs',
  'manifest.mjs', 'match.mjs', 'routes.mjs', 'routing-config.mjs', 'runtime.mjs', 'split.mjs'
]

export function stageFramework(sdk) {
  const { name } = JSON.parse(readFileSync(join(sdk, 'package.json'), 'utf8'))
  if (!['vesseljs','vessel-react'].includes(name)) throw Error('Unrecognized Vessel SDK package.')
  for (const file of frameworkFiles) {
    const dest = join(sdk, 'src', file)
    let code = readFileSync(join(import.meta.dirname, '../../packages/blessjs/src', file), 'utf8')
    if (file === 'standalone/bundle.mjs') {
      // The registry and the local installer use different optimized
      // resolvers. Keep each one's exact linker, sharing only the entry
      // that imports the renderer features the app actually uses.
      const entry = /^function bootstrap\(root, manifest\) \{[\s\S]*?^\}/m
      const release = readFileSync(dest, 'utf8')
      if (!entry.test(code) || !entry.test(release)) throw Error('Review the standalone entry point.')
      const bootstrap = code.match(entry)[0]
      const define = `'process.env.NODE_ENV':'"production"'`
      if (!release.includes(define)) throw Error('Review standalone build mode defines.')
      code = "import { buildModeDefines } from '../split.mjs'\n" +
        release.replace(entry, () => bootstrap).replace(define,'...buildModeDefines(false)')
    }
    if (file === 'build.mjs') {
      // Retain the release SDK's parallel standalone linker and publish step.
      const marker = 'export async function buildApp('
      const release = readFileSync(dest, 'utf8')
      if (!code.includes(marker) || !release.includes(marker)) throw Error('Review the Vessel build entry point.')
      code = code.slice(0, code.indexOf(marker)) + release.slice(release.indexOf(marker))
      code = code.replaceAll('.bless-gzip', '.vessel-gzip')
    }
    if (file === 'compile-plugins.mjs') code = code.replaceAll("'blessjs/", "'" + name + "/")
      .replaceAll("'blessjs'", "'" + name + "'")
    if (file === 'explain.mjs') code = code.replaceAll('.bless', '.vessel')
      .replaceAll('bless build', 'vessel build').replace('✦ Bless', '✦ Vessel')
      .replace('BLESS_TRACE_FILE', 'VESSEL_TRACE_FILE')
    // The workspace renderer already uses the standalone request optimizations.
    if (['assets.mjs', 'manifest.mjs', 'origin.mjs', 'responses.mjs'].includes(file))
      code = sourceFile('src/' + file, code)
    if (file === 'runtime.mjs' || file === 'standalone/renderer.mjs') code = code.replaceAll('Bless ·', 'Vessel ·')
    if (file === 'client.mjs') code = code.replace("'Bless'", "'Vessel'").replace('✦ Bless', '✦ Vessel')
      .replace('application/vnd.bless+json', 'application/vnd.vessel+json')
    writeFileSync(dest, code)
  }
}
