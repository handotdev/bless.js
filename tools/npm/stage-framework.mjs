import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// The registry and the local generator start from a checksum-verified SDK.
// Stage the same framework sources that the workspace tests exercise, only
// adapting the public product name. Keep the original native ABI and assets.
export const frameworkFiles = [
  'build.mjs', 'client.mjs', 'compile-plugins.mjs', 'dev.mjs', 'document.mjs',
  'explain.mjs', 'export.mjs', 'index.d.ts', 'static-view.mjs',
  'manifest.mjs', 'match.mjs', 'routes.mjs', 'routing-config.mjs', 'runtime.mjs', 'split.mjs'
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
    // The checkout installer retains the alpha.2 linker. It has no
    // per-build import.meta defines, so keep both render paths available.
    if (file === 'document.mjs' && name === 'vesseljs')
      code = code.replace('!import.meta.vesselInteractiveOnly && ', '')
    if (file === 'compile-plugins.mjs') code = code.replaceAll("'blessjs/", "'" + name + "/")
      .replaceAll("'blessjs'", "'" + name + "'")
    if (file === 'explain.mjs') code = code.replaceAll('.bless', '.vessel')
      .replaceAll('bless build', 'vessel build').replace('✦ Bless', '✦ Vessel')
      .replace('BLESS_TRACE_FILE', 'VESSEL_TRACE_FILE')
    if (file === 'manifest.mjs') code = code.replaceAll("'.bless'", "'.vessel'")
      .replaceAll('bless build', 'vessel build').replaceAll('Bless version', 'Vessel version')
    if (file === 'runtime.mjs') code = code.replace('Bless ·', 'Vessel ·')
    if (file === 'client.mjs') code = code.replace("'Bless'", "'Vessel'").replace('✦ Bless', '✦ Vessel')
      .replace('application/vnd.bless+json', 'application/vnd.vessel+json')
    writeFileSync(dest, code)
  }
}
