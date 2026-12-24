import { mkdirSync, symlinkSync } from 'node:fs'
import { join } from 'node:path'

// The offline rehearsals use the archived SDK. Resolve the published import
// inside the temporary test app so the listings run verbatim.
export function linkArchivedSdk(app, sdk = join(app, 'node_modules/blessjs')) {
  mkdirSync(join(app, 'node_modules'), { recursive: true })
  symlinkSync(sdk, join(app, 'node_modules/vessel-react'), 'dir')
}
