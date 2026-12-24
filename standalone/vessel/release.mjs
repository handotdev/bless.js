// Build the real published shape of an app without access to a workspace
// node_modules. Never modify an existing candidate or a promoted release.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {realpathSync,mkdtempSync,rmSync,readFileSync,statSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {randomUUID} from 'node:crypto'
import {tmpdir} from 'node:os'
import {artifacts,area,root,here,targets,evidence,version,engine,label,copy,make,files,json,text,
  save,print,stamp,digest,hash,recording,replay} from './shared.mjs'
import {bundles,inspectPack,packageEnv,report} from './pack.mjs'
import {apps,install,command,inputs} from './apps.mjs'
import {compare,inspect} from './payload.mjs'
import {checkSite} from './site.mjs'

export const location=tag=>join(area,'releases',label(tag))
export const proof=tag=>join(evidence,'releases',label(tag))
export const published=()=>json(join(artifacts,'release.json'))
const groups={'starter':['starter'],site:['landing'],core:['record-shop','dynamic-hello','stress'],
  other:['greetings-full','label-maker','crate'],all:apps}
const local=process.platform+'-'+process.arch
const shaList=items=>items.map(r=>r.sha256+'  '+r.target+'/'+r.name+'\n').sort().join('')
const rowPath=r=>r.target+'-'+r.name+'.json'

export function build(tag,pack,group='all',platform='all',repeat=2){
  const list=groups[group]
  const chosen=platform==='all'?targets:[platform]
  const sourceDir=pack==='local'?join(artifacts,'packages'):bundles(pack)
  const sdk=pack==='local'?published().pack:label(pack)
  const inv=inspectPack(sdk,sourceDir)
  assert([1,2].includes(repeat)&&list&&chosen.every(t=>inv.platforms.includes(t)))
  const dir=make(proof(tag)),dest=make(location(tag))
  const {log,source}=recording()
  for(const f of ['shared','create','apps','release','site','pack','payload'])log(join(here,f+'.mjs'))
  for(const f of ['standalone/tests/helpers.mjs','tests/support.mjs'])log(join(root,f))
  for(const f of ['standalone/tests/fixture','standalone/tests/stress/app']){
    for(const name of files(join(root,f)))log(join(root,f,name))
  }
  log(report(sdk))
  const r={tag,pack:sdk,command:[tag,pack,group,platform,repeat],started:stamp(),version,node:process.version,
    group,apps:list,targets:chosen,passes:repeat,framework:inv.framework.sha256,generator:inv.generator.sha256,
    manifest:digest(join(sourceDir,'manifest.json')),source,builds:[],passed:false}
  const tmp=realpathSync(mkdtempSync(join(process.platform==='darwin'?'/private/tmp':tmpdir(),'vessel-release-')))
  const canary='private-'+randomUUID()
  const home=make(join(tmp,'home'))
  const env={...packageEnv(home),BLESS_SECRET:canary,VESSEL_SECRET:canary,BLESS_SHOP_DB:join(home,canary),
    VESSEL_SHOP_DB:join(home,canary),BLESS_TEST_ORACLE:canary}
  const run=(app,...args)=>command(app,env,...args)
  try{
    r.npm=run(home,'npm','--version').trim()
    for(let pass=1;pass<=repeat;pass++){
      const parent=make(join(tmp,pass===1?'No parent packages':'Another root Ω with spaces'))
      for(const name of list){
        r.current={pass,name}
        const {app,source:identity,installMs,prepareMs}=install(sourceDir,parent,name,env,log)
        if(pass===1)save(join(dir,name+'-inputs.json'),print(identity))
        else assert.deepEqual(identity,json(join(dir,name+'-inputs.json')))
        for(const target of chosen){
          r.current.target=target
          const start=performance.now()
          const stdout=run(app,'npm','run','build','--','--standalone',...target===local?[]:['--target',target])
          const wallMs=Math.round(performance.now()-start)
          const folder=join(app,'.vessel/build'),meta=json(join(folder,'standalone.json'))
          assert.equal(meta.target,target)
          assert.equal(meta.output,'dist/'+name)
          assert.equal(meta.hostSha256,inv.hosts[target].sha256)
          assert(stdout.includes('Vessel')&&stdout.includes(engine)&&stdout.includes('Run ./'+meta.output)&&stdout.includes(target))
          if(name==='record-shop')assert(stdout.includes('VESSEL_SHOP_DB')&&stdout.includes('BLESS_SHOP_DB'),stdout)
          assert.deepEqual(files(join(app,'dist')),[name])
          const file=join(app,meta.output)
          assert(statSync(file).mode&0o111)
          const bytes=readFileSync(file)
          assert.equal(hash(bytes),meta.sha256)
          assert.equal(bytes.length,meta.bytes)
          for(const secret of [root,tmp,app,canary,'sourceMappingURL=data:application/json;base64,']){
            assert(!bytes.includes(secret)&&!print(meta).includes(secret),'Private build input found in '+name)
          }
          const parsed=compare(bytes,meta,folder)
          if(name==='label-maker')assert.deepEqual(meta.packages.find(p=>p.name==='zod'),{name:'zod',version:'4.6.0',license:'MIT'})
          if(name==='landing'){
            const downloaded=parsed.assets.find(a=>a.path.endsWith(inv.generator.name))
            assert.equal(hash(downloaded.plain),inv.generator.sha256)
          }
          const entry={pass,name,target,inputs:identity.sha256,installMs,prepareMs,wallMs,cliMs:meta.totalMs,
            bytes:bytes.length,sha256:meta.sha256,payload:parsed.proof,hostBytes:meta.hostBytes,
            sizes:meta.sizes,routes:meta.routes,files:meta.files}
          if(target===local){
            assert.deepEqual(JSON.parse(run(home,file,'--inspect')),parsed.info)
            assert.equal(run(home,file,'--version').trim(),'Vessel standalone '+version+' / Blood 0.0.19 / '+engine)
            assert.equal(run(home,file,'--licenses').trim(),parsed.licenses.toString().trim())
            const route=name==='greetings-full'||name==='dynamic-hello'?'/hello/River':name==='crate'?'/crate':'/'
            const fact=JSON.parse(run(app,process.execPath,'node_modules/vesseljs/bin/vessel.mjs','explain',route,'--json'))
            assert.equal(fact.observed,null)
            assert.equal(fact.build.executable.sha256,entry.sha256)
            if(pass===1)save(join(dir,name+'-explain.json'),print(fact))
          }
          const staged=join(dest,target,name)
          if(pass===1){
            entry.gzip=gzipSync(bytes).length
            copy(file,staged)
            save(join(dir,rowPath(entry)),print(meta))
          }else{
            assert.equal(digest(staged),entry.sha256,'Fresh installation changed '+target+' '+name)
            const first=r.builds.find(b=>b.target===target&&b.name===name)
            entry.gzip=first.gzip
            assert.deepEqual(first.payload,entry.payload)
          }
          console.log(pass,target,name,entry.sha256,wallMs+' ms')
          r.builds.push(entry)
        }
        assert.deepEqual(inputs(app),identity)
      }
    }
    delete r.current
    const sums=shaList(r.builds.filter(b=>b.pass===1))
    r.checksums=digest(save(join(dest,'SHA256SUMS'),sums))
    r.passed=true
  }finally{
    r.ended=stamp()
    save(join(dir,'release.json'),print(r))
    rmSync(tmp,{recursive:true,force:true})
  }
  return r
}

export function review(tag,dir=location(tag),packages,full=false){
  const base=proof(tag),r=json(join(base,'release.json'))
  assert(r.tag===tag&&r.passed&&r.version===version)
  replay(r.source)
  if(r.apps.includes('landing'))checkSite()
  assert.deepEqual(r.apps,groups[r.group])
  assert.deepEqual(r.targets,r.command[3]==='all'?targets:[r.command[3]])
  assert([1,2].includes(r.passes)&&r.passes===r.command[4])
  if(full)assert(r.group==='all'&&r.passes===2&&r.command[3]==='all')
  const sdk=inspectPack(r.pack,packages??bundles(r.pack))
  assert.equal(sdk.framework.sha256,r.framework)
  assert.equal(sdk.generator.sha256,r.generator)
  const first=r.builds.filter(b=>b.pass===1)
  assert.equal(r.builds.length,r.apps.length*r.targets.length*r.passes)
  assert.equal(text(join(dir,'SHA256SUMS')),shaList(first))
  assert.equal(digest(join(dir,'SHA256SUMS')),r.checksums)
  for(const t of r.targets){
    assert.deepEqual(files(join(dir,t)),r.apps.slice().sort())
    for(const name of r.apps){
      const rows=r.builds.filter(b=>b.name===name&&b.target===t)
      assert.deepEqual(rows.map(s=>s.pass),r.passes===2?[1,2]:[1])
      const input=json(join(base,name+'-inputs.json'))
      assert.equal(hash(JSON.stringify(input.rows)),input.sha256)
      const file=join(dir,t,name),bytes=readFileSync(file)
      assert(statSync(file).mode&0o111)
      const meta=json(join(base,rowPath(rows[0])))
      assert(meta.target===t&&meta.name===name&&meta.hostSha256===sdk.hosts[t].sha256)
      assert.equal(meta.sha256,hash(bytes))
      const parsed=inspect(bytes,meta)
      if(name==='landing')assert.equal(hash(parsed.assets.find(a=>a.path.endsWith(sdk.generator.name)).plain),r.generator)
      for(const row of rows){
        assert.equal(row.inputs,input.sha256)
        assert.equal(row.bytes,bytes.length)
        assert.equal(row.sha256,meta.sha256)
        assert.deepEqual(row.payload,parsed.proof)
        assert.deepEqual(row.sizes,meta.sizes)
      }
    }
  }
  console.log(tag,r.builds.length,'builds verified',r.checksums)
  return r
}

export function promoted(){
  const p=published()
  assert.equal(p.proof,digest(join(proof(p.tag),'release.json')))
  const r=review(p.tag,artifacts,join(artifacts,'packages'),true)
  assert.equal(r.pack,p.pack)
  return r
}
function promote(tag){
  const r=review(tag,location(tag),undefined,true)
  const dest=make(artifacts)
  for(const [src,target] of [[location(tag),dest],[bundles(r.pack),join(dest,'packages')]]){
    for(const name of files(src))copy(join(src,name),join(target,name))
  }
  save(join(dest,'release.json'),print({tag,pack:r.pack,proof:digest(join(proof(tag),'release.json'))}))
  promoted()
}
if(import.meta.filename===process.argv[1]){
  const [tag,pack,group,platform,repeat]=process.argv.slice(2)
  if(tag==='--check')promoted()
  else if(pack==='--check')review(tag)
  else if(pack==='--promote')promote(tag)
  else{
    build(tag,pack,group,platform,repeat?Number(repeat):2)
    review(tag,location(tag),pack==='local'?join(artifacts,'packages'):undefined)
  }
}
