// Compare full signed CLI builds in alternating order. Keep source, tests,
// dependency tree, app, V8 build, file names, and filesystem paths constant.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync,renameSync,readdirSync} from 'node:fs'
import {appName,generateVessel,buildVessel,inventoryVessel} from '../frameworks/vessel.mjs'
import {provenance,counters,utilization} from '../frameworks/collect.mjs'
import {order} from '../../bench/options.mjs'
import {spread} from '../../bench/report.mjs'
import {round} from '../../bench/http.mjs'
import {pipeline} from './pipeline.mjs'
import {area,evidence,here,path,make,label,text,hash,digest,json,print,save,replay,stamp} from './shared.mjs'

const arms=['series','overlap']
const suite=mode=>({
  smoke:{pages:[100],passes:1,phases:['clean','repeat','edit','restore']},
  sample:{pages:[12,100,1000],passes:3,phases:['clean','repeat']},
  study:{pages:[12,100],passes:10,phases:['clean','repeat','edit','restore']},
  large:{pages:[1000],passes:8,phases:['clean','repeat','edit','restore']}
})[mode]
const directory=tag=>join(evidence,'compiler',label(tag))
const reference=['src/build.mjs','src/standalone/package.mjs']
function reject(dir,home,before){
  const file=join(dir,'app/view.tsx'),input=text(file)
  const config=join(dir,'tsconfig.json'),away=join(dir,'removed-config.json')
  const checks=[]
  for(const [name,message] of [['type',/TS2322/],['missing',/tsconfig[.]json/],['syntax',/view[.]tsx/]]){
    const log=join(home,name+'.txt')
    if(name==='type')writeFileSync(file,input+'\nconst cannot: number = "string"\n')
    if(name==='missing')renameSync(config,away)
    if(name==='syntax')writeFileSync(file,input+'\nexport const broken = ;\n')
    try{
      assert.throws(()=>buildVessel(dir,home,log,'repeat'))
      const logText=text(log)
      assert.match(logText,message)
      assert(!/UnhandledPromiseRejection|unhandledRejection/.test(logText))
      assert.deepEqual(readdirSync(join(dir,'dist')),[appName])
      assert(!readdirSync(join(dir,'.vessel')).some(f=>f.startsWith('stage-')))
      assert.deepEqual(inventoryVessel(dir),before)
      checks.push({name,diagnostic:logText.match(message)[0],retained:before.sha256})
    }finally{
      writeFileSync(file,input)
      if(name==='missing')renameSync(away,config)
    }
  }
  const repair=buildVessel(dir,home,join(home,'repair.txt'),'repeat')
  assert.equal(repair.executable.sha256,before.sha256)
  return {checks,repair:repair.executable.sha256}
}
function run(tag,pack,mode){
  const base=make(join(area,'pipeline',label(tag))),out=make(directory(tag))
  const test=suite(mode)
  assert(test)
  const r={tag,pack,test,mode,...provenance(),started:stamp(),apps:[],passed:false}
  for(const f of [import.meta.filename,join(here,'pipeline.mjs')])r.source[path(f)]=digest(f)
  const store=()=>writeFileSync(join(out,'run.json'),print(r))
  try{
    for(const pages of test.pages){
      const work=make(join(base,String(pages))),home=make(join(work,'home')),dir=join(work,appName)
      const input=generateVessel(pack,work,pages)
      const sdk=join(dir,'node_modules/vesseljs')
      const series=Object.fromEntries(reference.map(f=>[f,text(join(sdk,f))]))
      const overlap=Object.fromEntries(reference.map(f=>[f,pipeline(f,series[f])]))
      const versions={series,overlap}
      const set=id=>{
        for(const f of reference)writeFileSync(join(sdk,f),versions[id][f])
      }
      const app={pages,input,series:reference.map(f=>hash(series[f])),overlap:reference.map(f=>hash(overlap[f])),blocks:[]}
      r.apps.push(app)
      store()
      try{
        // Warm both compilers and compare the entire produced app before timing.
        for(const id of arms){
          set(id)
          buildVessel(dir,home,join(work,'pre-'+id+'.txt'))
          const inv=inventoryVessel(dir)
          app.inv??=inv
          assert.deepEqual(inv,app.inv)
        }
        if(pages===test.pages[0])app.rollback=reject(dir,home,app.inv)
        for(let index=0;index<test.passes;index++)for(const id of order(arms,index)){
          set(id)
          for(const phase of test.phases){
            const log=[pages,index,id,phase].join('-')+'.txt'
            const before=counters()
            const build=buildVessel(dir,home,join(work,log),phase)
            const end=counters()
            const {sha256}=build.executable
            if(phase==='edit'){
              app.edit??=sha256
              assert.equal(sha256,app.edit)
              assert.notEqual(sha256,app.inv.sha256)
            }else assert.equal(sha256,app.inv.sha256)
            const meta=json(join(dir,'.vessel/build/standalone.json'))
            assert.equal(meta.sha256,sha256)
            app.blocks.push({index,id,phase,build,cli:meta.totalMs,before,end,busy:utilization(before,end)})
            console.log(pages,index+1,id,phase,Math.round(build.ms),meta.totalMs,sha256.slice(0,16))
            store()
          }
        }
      }finally{set('series')}
    }
    r.passed=true
  }catch(e){r.failure=e.stack.slice(-1800);throw e}
  finally{r.ended=stamp();store()}
}

export function auditPipeline(tag){
  const file=join(directory(tag),'run.json')
  const r=json(file)
  assert(r.tag===tag&&r.passed)
  replay(r.source)
  assert.deepEqual(r.test,suite(r.mode))
  const {test}=r,rows=[]
  assert.deepEqual(r.apps.map(a=>a.pages),test.pages)
  for(const app of r.apps){
    if(app.pages===test.pages[0]){
      assert.deepEqual(app.rollback.checks.map(b=>b.name),['type','missing','syntax'])
      assert(app.rollback.checks.every(b=>b.retained===app.inv.sha256))
      assert.equal(app.rollback.repair,app.inv.sha256)
    }
    for(const [i,x] of app.series.entries())assert.notEqual(x,app.overlap[i])
    const expected=Array.from({length:test.passes},(_,i)=>order(arms,i).flatMap(id=>test.phases.map(p=>[i,id,p]))).flat()
    assert.deepEqual(app.blocks.map(b=>[b.index,b.id,b.phase]),expected)
    for(const b of app.blocks){
      assert(b.build.ms>0&&b.cli>0)
      assert.equal(b.busy,utilization(b.before,b.end))
      assert.equal(b.build.executable.host,app.input.pinned)
      assert.equal(b.build.executable.sha256,b.phase==='edit'?app.edit:app.inv.sha256)
    }
    for(const phase of test.phases){
      const group=app.blocks.filter(b=>b.phase===phase)
      const [a,b]=arms.map(id=>group.filter(b=>b.id===id).map(b=>round(b.build.ms)))
      const ratios=a.map((v,i)=>round(v/b[i]))
      rows.push({pages:app.pages,phase,series:spread(a),overlap:spread(b),wins:ratios.filter(x=>x>1).length,
        speed:spread(ratios),busy:spread(group.map(b=>b.busy))})
    }
  }
  return {tag,pack:r.pack,mode:r.mode,run:digest(file),rows}
}
if(import.meta.filename===process.argv[1]){
  const [tag,pack='local',mode='smoke']=process.argv.slice(2)
  if(pack!=='--check')run(tag,pack,mode)
  const data=auditPipeline(tag)
  const f=join(directory(tag),'summary.json')
  if(pack==='--check')assert.deepEqual(data,json(f))
  else save(f,print(data))
  for(const r of data.rows)console.log(r.pages,r.phase,r.series.median,r.overlap.median,r.wins,r.speed.median)
}
