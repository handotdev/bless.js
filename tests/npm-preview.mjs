// Exercise both private pre-publication installers with a disconnected npm.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest, execute, explain, json, root, text } from './support.mjs'
import { launch } from '../standalone/tests/service.mjs'

const release = join(root,'.work/npm-release')
const preview = join(release,'preview')
const { version, framework, runtimes } = json(join(release,'manifest.json'))
const previews = json(join(preview,'manifest.json'))
const local = process.platform + '-' + process.arch
const pin = runtimes[local]
assert.equal(previews.version,version)
assert(previews.compact.size < 1_000_000)
function checkProject(cwd,env) {
  const project=join(cwd,'side a')
  const create=[join(root,'examples/delivery/project.mjs'),project]
  execute(process.execPath,create,cwd,env)
  const page=join(project,'app/page.tsx')
  const source=text(page)
  const lock=join(project,'package-lock.json')
  const sha=digest(lock)
  assert.equal(digest(join(project,'vendor/vessel-react.tgz')),digest(join(release,framework.filename)))
  execute('npm',['ci','--offline','--ignore-scripts'],project,env)
  assert.equal(digest(lock),sha)
  const bin=join(project,'node_modules/.bin/vessel')
  execute('npm',['run','check'],project,env)
  execute('npm',['run','build'],project,env)
  for (const [path,mode] of [['/','html'],['/tempo','islands'],['/search','full']]) {
    const analysis=explain(project,path,env,bin).build.browser
    assert.equal(analysis.mode,mode)
    assert(analysis.wireBytesWithGzip<=analysis.maxInitialJsBytes)
  }
  const manifest=join(project,'.vessel/build/manifest.json')
  const working=digest(manifest)
  writeFileSync(page,'"use client"\n'+source)
  assert.throws(()=>execute(process.execPath,create,cwd,env),/Choose a new directory/)
  assert.equal(text(page),'"use client"\n'+source)
  assert.throws(()=>execute(bin,['build'],project,env),/maxInitialJsBytes/)
  assert.equal(digest(manifest),working)
  assert.equal(explain(project,'/',env,bin).build.browser.wireBytesWithGzip,0)
  console.log('Verified the editable Side A project, all delivery modes and zero-byte budget rollback')
}

let expected
for (const kind of ['compact','bundled']) {
  const home = realpathSync(mkdtempSync(join(tmpdir(),'vessel-local-')))
  try {
    const cwd = join(home,'start here')
    mkdirSync(cwd)
    const item = previews[kind]
    const tgz = join(preview,kind==='compact'?'compact':'.',item.filename)
    assert.equal('sha512-'+createHash('sha512').update(readFileSync(tgz)).digest('base64'),item.integrity)
    // Reuse only dependency blobs. A stale extracted installer for the same
    // preview version must never satisfy this test or accumulate in the repo.
    const cache = join(home,'cache')
    mkdirSync(cache)
    symlinkSync(join(process.env.npm_config_cache || join(root,'.work/npm'),'_cacache'),join(cache,'_cacache'),'dir')
    const env = {
      PATH:process.env.PATH.split(':').filter(p=>!p.includes('node_modules')).join(':'),
      HOME:home,CI:'1',npm_config_cache:cache,
      npm_config_userconfig:'/dev/null',npm_config_globalconfig:join(home,'global.npmrc'),
      npm_config_offline:'true',npm_config_audit:'false',npm_config_fund:'false',npm_config_update_notifier:'false',
      VESSEL_RUNTIME_CACHE:join(home,'runtime cache')
    }
    execute('npx',['--yes','--package=file:'+tgz,'create-vessel-app','my-app','--offline'],cwd,env)
    const app = join(cwd,'my-app'), vendor = join(app,'vendor')
    assert.equal(json(join(app,'node_modules/vessel-react/package.json')).version,version)
    assert.equal(digest(join(vendor,'vessel-react.tgz')),digest(join(release,framework.filename)))
    const bin = join(app,'node_modules/.bin/vessel')
    assert.equal(execute(bin,['--version'],app,env),version)
    execute('npm',['run','build'],app,env)
    if (kind==='compact') {
      assert.deepEqual(readdirSync(vendor),['vessel-react.tgz'])
      copyFileSync(join(release,pin.filename),join(vendor,pin.filename))
    } else {
      for (const {filename} of Object.values(runtimes))
        assert.equal(digest(join(vendor,filename)),digest(join(release,filename)))
    }
    env.npm_config_cache = join(home,'empty')
    execute(bin,['runtime','--offline'],app,env)
    execute(bin,['build','--standalone','--offline'],app,env)
    const file = join(app,'dist/my-app')
    const sha = digest(file)
    if (expected) assert.equal(sha,expected)
    expected = sha
    const server = await launch(file,{cwd:home})
    try {
      const response = await server.get('/')
      assert.equal(response.status,200)
      assert.match(await response.text(),/Add a star/)
    } finally { await server.stop() }
    if (kind==='compact') checkProject(cwd,{...env,npm_config_cache:cache})
    console.log('Verified',kind,'installer, offline build and standalone executable',sha)
  } finally { rmSync(home,{recursive:true,force:true}) }
}
