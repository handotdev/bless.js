// Exercise the packed generator, even from the development workspace.
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const standalone = process.argv[2]==='--standalone'
const output = join(root,standalone?'standalone/artifacts/packages':'artifacts')
const { generator } = JSON.parse(readFileSync(join(output, 'manifest.json')))
const tar = join(output, generator.file)
if (createHash('sha256').update(readFileSync(tar)).digest('hex') !== generator.sha256)
  throw new Error('Local generator checksum mismatch. Run npm run '+(standalone?'pack:standalone':'pack:local')+' again.')
mkdirSync(join(root, '.work'), { recursive: true })
const tmp = mkdtempSync(join(root, '.work/generate-'))
try {
  execFileSync('tar', ['-xzf', tar, '-C', tmp])
  const result = spawnSync(process.execPath, [join(tmp,'package/bin/create-bless.mjs'), ...process.argv.slice(standalone?3:2)], {
    cwd: resolve(process.env.INIT_CWD || process.cwd()), stdio: 'inherit',
    env: { PATH: process.env.PATH, HOME: tmp, npm_config_cache: join(root,'.work/npm'), npm_config_update_notifier:'false' }
  })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
} finally { rmSync(tmp, { recursive:true, force:true }) }
