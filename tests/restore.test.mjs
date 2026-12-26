// Exercise exactly the files present in a sparse source checkout before
// installing dependencies. No archived SDK, Git, Blood or V8 available.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'

const root = resolve(import.meta.dirname,'..')
const manifest = 'native/prebuilt/manifest.json'
function checkout(t) {
  const dir = mkdtempSync(join(tmpdir(),'vessel restore '))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const file = name => join(dir,name)
  for (const name of ['package.json','tools/restore-vessel.mjs','native/listener-inputs.mjs',
    'native/toolchain.mjs','native/blood.version','native/notices','native/prebuilt/listeners',manifest]) {
    mkdirSync(dirname(file(name)),{recursive:true})
    cpSync(join(root,name),file(name),{recursive:true})
  }
  const scripts = JSON.parse(readFileSync(file('package.json'))).scripts
  const [command,script] = scripts.restore.split(' ')
  assert.equal(command,'node')
  const run = () => execFileSync(process.execPath,[script],{
    cwd:dir,stdio:'pipe',env:{PATH:dir},timeout:10000,encoding:'utf8'
  })
  return {file,run,release:JSON.parse(readFileSync(file(manifest)))}
}

test('offline restore installs the npm listeners in both locations exactly once', t=>{
  const {file,run,release} = checkout(t)
  run()
  const snapshot = () => {
    const inodes = []
    for (const [target,sha] of Object.entries(release.listeners)) {
      for (const dir of ['native/bin','packages/blessjs/bin']) {
        const path = file(dir+'/bless-'+target)
        assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'),sha)
        const stat = statSync(path)
        assert.ok(stat.mode & 0o100)
        inodes.push(stat.ino)
      }
    }
    assert.equal(new Set(inodes).size,6)
    for (const name of ['LICENSE','THIRD-PARTY-NOTICES.md','UNICODE-LICENSE.txt'])
      assert.deepEqual(readFileSync(file('packages/blessjs/bin/notices/'+name)),readFileSync(file('native/notices/'+name)))
    return inodes
  }
  const before = snapshot()
  run()
  assert.deepEqual(snapshot(),before)
  chmodSync(file('native/bin/bless-linux-x64'),0o644)
  assert.throws(run,/Preserving native\/bin\/bless-linux-x64/)
})

test('restore checks compressed inputs and decompressed bytes before staging any files',t=>{
  const {file,run,release} = checkout(t)
  release.listeners['linux-x64'] = '0'.repeat(64)
  writeFileSync(file(manifest),JSON.stringify(release))
  assert.throws(run,/Listener checksum mismatch for linux-x64/)
  assert.equal(existsSync(file('native/bin')),false)
  writeFileSync(file('native/prebuilt/listeners/linux-x64.gz'),'bad data')
  assert.throws(run,/Listener archive checksum mismatch for linux-x64/)
  assert.equal(existsSync(file('packages')),false)
  assert.equal(existsSync(file('native/bin')),false)
})

test('restore preserves a workspace-only build and refuses redirected writes',t=>{
  const {file,run} = checkout(t)
  const custom = file('packages/blessjs/bin/bless-linux-x64')
  mkdirSync(dirname(custom),{recursive:true})
  writeFileSync(custom,'local build',{mode:0o755})
  assert.throws(run,/Preserving packages\/blessjs\/bin\/bless-linux-x64/)
  assert.equal(readFileSync(custom,'utf8'),'local build')
  assert.equal(existsSync(file('native/bin')),false)
  rmSync(custom)
  mkdirSync(file('external'))
  symlinkSync(file('external'),file('native/bin'),'dir')
  assert.throws(run,/Expected a directory at/)
  assert.equal(existsSync(file('external/bless-darwin-arm64')),false)
  rmSync(file('native/bin'))
  symlinkSync(file('external/missing'),custom)
  assert.throws(run,/Preserving packages\/blessjs\/bin\/bless-linux-x64/)
  assert.equal(existsSync(file('native/bin')),false)
})
