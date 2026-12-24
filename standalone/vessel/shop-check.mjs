// Follow the user-facing checkout workflow in a clean folder. Verify both
// source and binary against the shipped shop and then exercise the result.
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync,spawnSync} from 'node:child_process'
import {mkdtempSync,realpathSync,mkdirSync,existsSync,symlinkSync,rmSync} from 'node:fs'
import {openBrowser} from '../../bench/browser.mjs'
import {shopFlow,auditFlow} from '../frameworks/store-browser.mjs'
import {runServer} from '../frameworks/server.mjs'
import {inputs} from './apps.mjs'
import {artifacts,here,root,evidence,make,json,text,label,stamp,save,print,digest,recording,replay} from './shared.mjs'
const packed=join(artifacts,'packages','manifest.json')
const original=join(artifacts,'darwin-arm64/record-shop')
const file=tag=>join(evidence,'examples',label(tag)+'.json')
const release=()=>join(evidence,'releases',label(json(join(artifacts,'release.json')).tag),'record-shop-inputs.json')
async function live(tag){
  const {log,source}=recording()
  for(const f of [import.meta.filename,join(here,'create-shop.mjs'),join(here,'create.mjs'),join(here,'Shop.md'),
    join(here,'apps.mjs'),join(root,'bench/browser.mjs'),join(root,'standalone/frameworks/server.mjs'),
    join(root,'standalone/frameworks/store-browser.mjs'),original,release(),packed])log(f)
  assert(!existsSync(file(tag)))
  const base=realpathSync(mkdtempSync(join(tmpdir(),'vessel-example-')))
  const r={tag,source,node:process.version,started:stamp(),passed:false}
  const env={PATH:process.env.PATH,LANG:'en_US.UTF-8',HOME:base,npm_config_cache:join(root,'.work/npm'),
    npm_config_workspaces:'false',npm_config_userconfig:join(base,'user-npmrc'),npm_config_globalconfig:join(base,'global-npmrc'),
    npm_config_update_notifier:'false',npm_config_offline:'true'}
  const run=(cwd,...args)=>execFileSync('npm',args,{cwd,env,encoding:'utf8',timeout:240000})
  const create=(directory,...args)=>run(root,'run','create:shop','--',directory,...args)
  try{
    for(let f=base;;f=dirname(f)){
      assert(!existsSync(join(f,'node_modules')))
      if(f===dirname(f))break
    }
    const app=join(base,'record-shop')
    const skip=join(base,'Sources only')
    create(skip,'--no-install')
    assert(!existsSync(join(skip,'node_modules')))
    assert.equal(json(join(skip,'package.json')).name,'sources-only')
    assert(text(join(skip,'README.md')).includes('./dist/sources-only '))
    const before=inputs(skip)
    const folder=make(join(base,'empty'))
    const link=join(base,'link')
    symlinkSync(folder,link,'dir')
    for(const path of [skip,link]){
      const result=spawnSync(process.execPath,[join(here,'create-shop.mjs'),path,'--no-install'],{env,encoding:'utf8',cwd:base})
      assert.equal(result.status,1)
      assert.match(result.stderr,/Choose a new directory/)
    }
    assert.deepEqual(inputs(skip),before)
    assert.deepEqual(inputs(folder).rows,{})
    r.safety={skippedInstall:true,refusedBoth:true}
    create(app,'--offline')
    r.inputs=inputs(app)
    r.sdk=digest(join(app,'vendor/vesseljs.tgz'))
    const docs=text(join(app,'README.md'))
    const links=[...docs.matchAll(/\]\(([^)]+)\)/g)].map(m=>decodeURIComponent(m[1]))
    for(const link of links)assert(!link.startsWith('../')&&existsSync(join(app,link)),link)
    r.links=links.length
    run(app,'run','check')
    const exe=join(app,'dist/record-shop')
    run(app,'run','build','--','--standalone')
    r.binary=digest(exe)
    assert.equal(r.binary,digest(original))
    const browser=await openBrowser()
    try{
      r.chrome=browser.version()
      await runServer({id:'vessel',home:base,dir:app,exe},async s=>{r.flow=await shopFlow(browser,s)})
      auditFlow(r.flow)
    }finally{await browser.close()}
    assert(existsSync(join(app,'.data/shop.sqlite')))
    r.passed=true
  }catch(e){
    r.failure=String(e.stack).replaceAll(base,'<tmp>').replaceAll(root,'<root>').slice(0,2300)
    throw e
  }finally{
    r.ended=stamp()
    save(file(tag),print(r))
    rmSync(base,{force:true,recursive:true})
  }
}
export function check(tag){
  const f=file(tag),r=json(f)
  assert.equal(r.tag,tag)
  assert(r.passed&&r.started<r.ended)
  replay(r.source)
  const {rows}=json(release())
  assert.deepEqual(r.inputs.rows,{...rows,'README.md':r.inputs.rows['README.md']})
  assert.equal(r.sdk,json(packed).framework.sha256)
  assert.equal(r.binary,digest(original))
  assert.equal(r.links,6)
  assert.deepEqual(r.safety,{skippedInstall:true,refusedBoth:true})
  auditFlow(r.flow)
  return {tag,sha256:digest(f),binary:r.binary,files:Object.keys(rows).length}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode]=process.argv.slice(2)
  if(mode!=='--check')await live(tag)
  console.log(check(tag))
}
