import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// The registry and the local generator start from a checksum-verified SDK.
// Stage the same framework sources that the workspace tests exercise, only
// adapting the public product name. Keep the original native ABI and assets.
export const frameworkFiles = [
  'build.mjs', 'client.mjs', 'dev.mjs', 'export.mjs', 'index.d.ts',
  'manifest.mjs', 'match.mjs', 'routes.mjs', 'routing-config.mjs', 'runtime.mjs', 'split.mjs'
]

export function stageFramework(sdk) {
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
    if (file === 'manifest.mjs') code = code.replaceAll("'.bless'", "'.vessel'")
      .replaceAll('bless build', 'vessel build').replaceAll('Bless version', 'Vessel version')
    if (file === 'runtime.mjs') code = code.replace('Bless ·', 'Vessel ·')
    if (file === 'client.mjs') code = code.replace("'Bless'", "'Vessel'").replace('✦ Bless', '✦ Vessel')
      .replace('application/vnd.bless+json', 'application/vnd.vessel+json')
    writeFileSync(dest, code)
  }
}
