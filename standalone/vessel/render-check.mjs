// Differential checks against the public URL implementation plus the
// original isolated React suite on the server code from the npm archive.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {Script} from 'node:vm'
import {root,area,here,artifacts,evidence,stamp,digest,hash,make,text,print,label,json,save,replace,recording,replay} from './shared.mjs'
import {inspectPack,bundles} from './pack.mjs'
import {published} from './release.mjs'
import {renderVariant,testingOnly} from './render.mjs'

const dir=tag=>join(evidence,'renderers',label(tag))
const sourceFiles=['src/standalone/renderer.mjs','src/standalone/web-http.mjs']
const driver=join(root,'standalone/tests/web.mjs')
function profile(pack){
  const local=pack==='local'
  const path=local?join(artifacts,'packages'):bundles(pack)
  const sdk=inspectPack(local?published().pack:pack,path)
  return {path,sdk}
}
function outcome(fn){
  try{return fn()}
  catch(e){return e.constructor.name+' '+e.message}
}
function equivalent(URL){
  const request=new Script(testingOnly.href+'\n;requestHref').runInNewContext({URL})
  const origins=['http://127.0.0.1:3000','https://Example.COM:443','https://example.com:0443','http://[0:0:0:0:0:0:0:1]:8088',
    'http://[::1]:80','http://micro','http://0.0.0.0','https://a.b:99999','http://999.999.3.2','http://[:::]',
    'http://0x7f.1','http://127.0.0.1.','https://'+('abc.'.repeat(80))+'example.net','http://A:0001','http://localhost']
  const parts=['','blue','/','a%2Fb','a%2eb','..','.','?q=','a%20b','%2e','%2E%2e','Ω','𐀀','/?','/x:y','+','-','_',
    'a,;b','/%','%ff','~','A#x','?a=2+b','a=1&a=2','?a=1?','a%3Fb','a&b=c','/a/../b','//','\u0000','\udfff',
    ...Array.from({length:128},(_,i)=>String.fromCharCode(i))]
  let passed=0,invalid=0
  for(const origin of origins)for(const item of parts)for(const target of [
    '/'+item,'/x/'+item+'/y','/q?public=1&name='+item,'/x?'+item+'=1','/'+item+'?','/'+item+'?x='+item
  ]){
    const get=()=>new URL(origin+target).href
    const wanted=outcome(get)
    assert.equal(outcome(()=>request(origin,target)),wanted,JSON.stringify({origin,target}))
    if(!wanted.startsWith('http'))invalid++
    passed++
  }
  return {origins:origins.length,passed,invalid}
}
function counts(s){
  const n=key=>Number(s.match(new RegExp('^# '+key+' (\\d+)$','m'))?.[1])
  const check={tests:n('tests'),passed:n('pass'),skipped:n('skipped'),failed:n('fail'),cancelled:n('cancelled')}
  assert(check.tests>=10&&check.passed===check.tests&&!check.failed&&!check.cancelled&&!check.skipped)
  return check
}
async function run(tag,pack,arm){
  const {path,sdk}=profile(pack)
  const base=make(join(area,'renderers',label(tag)))
  const out=make(dir(tag))
  const {log,source}=recording()
  for(const f of [import.meta.filename,driver,join(here,'render.mjs')])log(f)
  const input=join(base,'package')
  const r={tag,arm,pack,source,started:stamp(),node:process.version,framework:sdk.framework.sha256,files:{},tests:[],passed:false}
  try{
    execFileSync('tar',['-xzf',join(path,sdk.framework.name),'-C',base])
    for(const [f,sum] of Object.entries(sdk.framework.members))assert.equal(digest(join(input,f)),sum)
    for(const f of sourceFiles){
      const file=join(input,f)
      const body=text(file)
      const result=renderVariant(arm,f,body)
      writeFileSync(file,result)
      r.files[f]={original:hash(body),actual:hash(result)}
    }
    const {URL}=await import(pathToFileURL(join(input,'src/standalone/web-url.mjs')))
    r.differential=equivalent(URL)
    const tests=replace(text(driver),'../../packages/blessjs/src/standalone/','./package/src/standalone/')
    for(const protocol of ['legacy','vessel']){
      const code=protocol==='legacy'?tests:tests.replaceAll('application/vnd.bless+json','application/vnd.vessel+json')
        .replaceAll('BLESS_ORIGIN','VESSEL_ORIGIN')
      const file=save(join(base,protocol+'.mjs'),code)
      const result=execFileSync(process.execPath,['--test','--test-reporter=tap',file],{cwd:base,timeout:60000,encoding:'utf8'})
      const summary=result.replaceAll(root,'<checkout>')
      save(join(out,protocol+'.tap'),summary)
      r.tests.push({protocol,source:hash(code),output:hash(summary),...counts(summary)})
    }
    r.passed=true
  }catch(e){
    if(e.stdout)save(join(out,'failed.tap'),e.stdout.replaceAll(root,'<checkout>'))
    r.failure=e.message.replaceAll(root,'<checkout>').slice(0,1200)
    throw e
  }finally{r.ended=stamp();save(join(out,'run.json'),print(r))}
}
export function auditRenderer(tag){
  const out=dir(tag)
  const file=join(out,'run.json')
  const r=json(file)
  assert(r.passed&&r.tag===tag)
  replay(r.source)
  const {sdk}=profile(r.pack)
  assert.equal(r.framework,sdk.framework.sha256)
  for(const f of sourceFiles){
    assert.equal(r.files[f].original,sdk.framework.members[f])
    if(r.arm==='base')assert.equal(r.files[f].original,r.files[f].actual)
  }
  assert.deepEqual(r.tests.map(t=>t.protocol),['legacy','vessel'])
  for(const row of r.tests){
    const log=join(out,row.protocol+'.tap')
    assert.equal(digest(log),row.output)
    assert.deepEqual(row,{...row,...counts(text(log))})
  }
  assert(r.differential.passed>=14000&&r.differential.invalid>0)
  return {tag,pack:r.pack,arm:r.arm,cases:r.tests.reduce((s,t)=>s+t.passed,0),
    differential:r.differential,receipt:digest(file)}
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack='local',arm='base']=process.argv.slice(2)
  if(pack!=='--check')await run(tag,pack,arm)
  console.log(auditRenderer(tag))
}
