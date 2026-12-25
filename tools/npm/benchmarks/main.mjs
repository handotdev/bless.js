// Build the comparison arm from a pinned upstream revision. The identical
// local version stamp lets us compare entire signed executables directly.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { json, root } from '../../../tests/support.mjs'

const delivery = process.argv.includes('--delivery')
const revision = delivery ? '973f5a20a51cf4205a3ee9386eb9390758cca1e9' : '02b108ea32f575a51478a3e13b8d31ce7df0233a'
const version = delivery ? '0.2.0-alpha.7' : '0.2.0-alpha.6'
const output = join(root,'.work/npm-benchmarks')
const dest = join(output,'main-'+revision.slice(0,7))
mkdirSync(output,{recursive:true})
assert(!existsSync(dest),'Use the existing baseline in '+dest)
const dir = mkdtempSync(join(output,'reference-'))
try {
  const files = ['tools/npm','standalone/vessel/create.mjs','standalone/vessel/shared.mjs',
    'standalone/production/packages','packages/blessjs/src','package.json','.npmrc']
  if (delivery) files.push('LICENSE','standalone/vessel')
  const archive = execFileSync('git',['archive',revision,...files],{cwd:root,maxBuffer:100*1024*1024})
  execFileSync('tar',['-xf','-','-C',dir],{input:archive})
  const env = { ...process.env, VESSEL_NPM_VERSION:version, npm_config_offline:'true',
    npm_config_cache:join(dir,'.work/npm'), PWD:dir }
  execFileSync(process.execPath,['tools/npm/pack.mjs'],{cwd:dir,env,stdio:'inherit'})
  const source = join(dir,'.work/npm-release')
  const manifest = json(join(source,'manifest.json'))
  assert.equal(manifest.version,version)
  assert(!manifest.runtimes)
  const receipt = {revision,...manifest}
  const pin = join(import.meta.dirname,'results',delivery?'delivery-reference.json':'main-packages.json')
  if (existsSync(pin)) assert.deepEqual(receipt,json(pin))
  writeFileSync(join(source,'reference.json'),JSON.stringify(receipt,null,2)+'\n')
  renameSync(source,dest)
  console.log('Prepared',dest)
} finally { rmSync(dir,{recursive:true,force:true}) }
