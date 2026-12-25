// The alpha.2 compiler and Blood routes have since changed on main. Supply
// those original inputs to the unmodified verifier. All evidence, release
// archives, checksums and verification code come from the current checkout.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { hash, root } from '../standalone/vessel/shared.mjs'

const [action, ...args] = process.argv.slice(2)
assert(['check', 'repack'].includes(action))
// git archive --format=tar.gz 152f8753c25b9b9d68061510a6f4b56d64763733 -- packages/blessjs native/src
const input = readFileSync(join(root, 'standalone/production/alpha2-source.tar.gz'))
assert.equal(hash(input), '5aabc44ed7db0376e9a6da4779761dc4e646015df39a06996718508b2b9232b1',
  'Recorded alpha.2 sources have changed.')
const view = mkdtempSync(join(tmpdir(), 'vessel-alpha2-'))
try {
  execFileSync('tar', ['-xzf', '-', '-C', view], { input })
  mkdirSync(join(view, 'standalone/production'), { recursive:true })
  cpSync(join(root, 'standalone/vessel'), join(view, 'standalone/vessel'), { recursive:true })
  for (const file of ['release.mjs', 'inspect.mjs', 'release.json']) {
    const path = join('standalone/production', file)
    copyFileSync(join(root, path), join(view, path))
  }
  if (action === 'repack') {
    mkdirSync(join(root, '.work'), { recursive:true })
    symlinkSync(join(root, '.work'), join(view, '.work'), 'dir')
  }
  for (const path of ['tools', 'packages/create-bless', 'native/notices', 'standalone/engine',
    'standalone/evidence', 'standalone/lab', 'standalone/native', 'standalone/tests',
    'standalone/production/evidence', 'standalone/production/packages']) {
    symlinkSync(join(root, path), join(view, path), 'dir')
  }
  for (const file of ['package.blood', 'check.mjs', 'static-check.mjs']) {
    copyFileSync(join(root, 'native', file), join(view, 'native', file))
  }
  const result = execFileSync(process.execPath, ['standalone/production/release.mjs', action, ...args],
    { cwd:view, encoding:'utf8', stdio:['ignore','pipe','inherit'] })
  process.stdout.write(result.replaceAll(view, () => root))
} finally {
  rmSync(view, { recursive:true, force:true })
}
