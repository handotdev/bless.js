// Exercise both private pre-publication installers with a disconnected npm.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { digest, execute, explain, json, root, serve, text, watchErrors } from './support.mjs'
import { launch } from '../standalone/tests/service.mjs'

const release = join(root,'.work/npm-release')
const preview = join(release,'preview')
const { version, framework, runtimes } = json(join(release,'manifest.json'))
const previews = json(join(preview,'manifest.json'))
const local = process.platform + '-' + process.arch
const pin = runtimes[local]
assert.equal(previews.version,version)
assert(previews.compact.size < 1_000_000)

async function browseProject(url) {
  const { chromium } = await import('playwright')
  const browser=await chromium.launch(process.env.CHROME?{executablePath:process.env.CHROME}:{channel:'chrome'})
  try {
    const visitor=await browser.newPage()
    const errors=watchErrors(visitor)
    const checkTempo=async expected=>{
      const response=await visitor.goto(url+'/tempo')
      assert.equal(response.status(),200)
      assert.equal(response.headers()['x-bless-cache']==='prerender',expected)
      const tap=visitor.getByRole('button',{name:'Tap the beat'})
      await tap.click()
      await tap.press('Space')
      assert.match(await visitor.locator('output').innerText(),/\d+ BPM/)
    }
    await checkTempo(true)
    await visitor.goto(url+'/')
    await visitor.getByLabel('Record title').fill('Blue Hour')
    await visitor.getByRole('button',{name:'Save'}).click()
    await visitor.getByText('Saved records (1)',{exact:true}).waitFor()
    await checkTempo(false)
    await visitor.goto(url+'/search')
    await visitor.getByText('Blue Hour',{exact:true}).waitFor()
    const stranger=await browser.newPage({javaScriptEnabled:false})
    await stranger.goto(url+'/')
    await stranger.getByText('Saved records (0)',{exact:true}).waitFor()
    assert.deepEqual(await stranger.locator('li').allTextContents(),[])
    assert.deepEqual(errors,[])
    console.log('Verified meter hydration on public and live visits, an HTML form and isolated shelves')
  } finally { await browser.close() }
}

async function checkProject(cwd,env) {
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
    const {browser,prerender}=explain(project,path,env,bin).build
    assert.equal(browser.mode,mode)
    assert(browser.wireBytesWithGzip<=browser.maxInitialJsBytes)
    assert.equal(prerender?.eligible,path==='/tempo'?true:undefined)
  }
  // A script-free shelf still uses a live loader. The public tempo page
  // can bypass React on the server while its meter hydrates in the browser.
  const server=await serve(project,{bin,env})
  try {
    const shelf=await server.get('/')
    assert.equal(shelf.status,200)
    assert.notEqual(shelf.headers.get('x-bless-cache'),'prerender')
    assert.doesNotMatch(await shelf.text(),/<script|modulepreload/i)
    const tempo=await server.get('/tempo')
    assert.equal(tempo.status,200)
    assert.equal(tempo.headers.get('x-bless-cache'),'prerender')
    const html=await tempo.text()
    assert.match(html,/data-vessel-root="0"/)
    const live=await server.get('/tempo',{headers:{cookie:'member=1'}})
    assert.equal(live.status,200)
    assert.notEqual(live.headers.get('x-bless-cache'),'prerender')
    assert.equal(await live.text(),html)
    if (process.argv.includes('--browser')) await browseProject(server.url)
  } finally { await server.stop() }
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

// Compile the published examples as a reader would, against the installed
// TypeScript version. Adding a working action must prevent a static export
// without destroying the last good public site.
function checkGuide(app,env,bin) {
  const guide=text(join(app,'node_modules/vessel-react/README.md'))
  const sample=(title,language='tsx',index=1)=>{
    const section=guide.split('## '+title+'\n')[1]?.split('\n## ')[0]
    const block=section?.split('```'+language+'\n')[index]?.split('```')[0]
    assert(block,'Missing '+language+' example in '+title)
    return block
  }
  const put=(route,source)=>{
    const dir=join(app,'app',route)
    mkdirSync(dir,{recursive:true})
    writeFileSync(join(dir,'page.tsx'),source)
  }
  const delivery='Pages that need no browser JavaScript'
  put('hello/[name]',sample('Add a page')+'\n'+sample('Prerender public pages','ts'))
  put('plain',sample(delivery))
  put('about',sample(delivery,'tsx',2))
  execute(bin,['export'],app,env)
  const page=path=>join(app,'dist',path,'index.html')
  for (const name of ['Emi','Han'])
    assert(text(page('hello/'+name)).replaceAll('<!-- -->','').includes('Hello, '+name))
  assert.doesNotMatch(text(page('plain')),/<script|modulepreload/i)
  assert.match(text(page('about')),/data-vessel-root="0"/)
  const published=digest(page('plain'))
  put('preferences',sample('Save a preference with a form'))
  writeFileSync(join(app,'vessel.config.json'),sample(delivery,'json'))
  assert.throws(()=>execute(bin,['export'],app,env),/action\(\) needs a server/)
  assert.equal(digest(page('plain')),published)
  execute(bin,['build'],app,env)
  const pageInfo=explain(app,'/hello/Emi',env,bin).build.prerender
  assert.equal(pageInfo.eligible,true)
  assert(pageInfo.html.bytes>0 && pageInfo.json.bytes>0)
  assert.equal(explain(app,'/hello/Unlisted',env,bin).build.prerender,undefined)
  const prefs=explain(app,'/preferences',env,bin).build
  assert(prefs.action)
  assert.equal(prefs.browser.mode,'html')
  assert.equal(prefs.browser.maxInitialJsBytes,0)
  assert.equal(prefs.browser.wireBytesWithGzip,0)
  assert.equal(explain(app,'/about',env,bin).build.browser.mode,'islands')
  console.log('Verified SDK guide examples, static export rollback and production form budget')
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
    if (kind==='compact') {
      await checkProject(cwd,{...env,npm_config_cache:cache})
      // Keep the previous standalone out of the static export directory.
      renameSync(file,join(home,'previous-standalone'))
      checkGuide(app,env,bin)
    }
    console.log('Verified',kind,'installer, offline build and standalone executable',sha)
  } finally { rmSync(home,{recursive:true,force:true}) }
}
