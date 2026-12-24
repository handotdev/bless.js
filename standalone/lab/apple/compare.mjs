// A separate native renderer experiment on the development Mac.
// No production package, app, host template or timed HTTP code imports this.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {spawnSync,execFileSync} from 'node:child_process'
import {join,resolve} from 'node:path'
import {cpus,release,loadavg} from 'node:os'
import {gzipSync,gunzipSync} from 'node:zlib'
import {digest,root,json} from '../../../tests/support.mjs'
import {engineStudy} from '../../bench/engine-study.mjs'
import {spread} from '../../../bench/report.mjs'
import {stats} from '../../../bench/http.mjs'

const base=join(root,'standalone/evidence/bench')
const dir=name=>{
  assert(name && /^[a-z0-9-]+$/.test(name))
  return join(base,name)
}
const hash=data=>createHash('sha256').update(data).digest('hex')
const now=()=>new Date().toISOString()
const command=(file,...args)=>execFileSync(file,args,{encoding:'utf8',cwd:root}).trim()
const files=()=>Object.fromEntries(['standalone/lab/apple/host.c','standalone/lab/apple/jsc.c',
  'standalone/lab/apple/compare.mjs','standalone/bench/engine.c','standalone/bench/engine-trial.js.in',
  'standalone/bench/engine-study.mjs','bench/http.mjs','bench/report.mjs']
  .map(p=>[p,digest(join(root,p))]))
const pairs=['quickjs','jsc']
const order=i=>i%2?[...pairs].reverse():pairs
const vm=join(root,'.work/standalone/lib/libvm.a')
const flags=engine=>['-mmacosx-version-min=15.0','-std=c11','-O3','-Werror','-Wall','-Wextra',
  '-DUSE_JSC='+(engine==='jsc'?1:0),'standalone/lab/apple/host.c',
  ...engine==='jsc'?['-framework','JavaScriptCore']:['-I.work/standalone/download/quickjs-0.18.0','.work/standalone/lib/libvm.a','-lm']]

function prepare(study,quick){
  const record=json(join(dir(study),'run.json'))
  const original=engineStudy(study,record.info.trial,quick)
  const {info}=original
  const run=json(join(dir(info.trial),'run.json'))
  const binary=readFileSync(join(root,run.savedExecutable))
  assert.equal(hash(binary),info.executable)
  const marker=binary.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(marker>0)
  const p=Number(binary.readBigUInt64LE(marker+32))
  const index=p+5+binary.readUInt32LE(p)
  const script=binary.subarray(index+4,index+4+binary.readUInt32LE(index))
  assert.equal(script.length,info.bytes)
  assert.equal(hash(script),info.application)
  const template=readFileSync(join(root,'standalone/bench/engine-trial.js.in'),'utf8')
  const round=i=>{
    const group=record.groups[i]
    const {ids}=JSON.parse(gunzipSync(readFileSync(join(dir(study),group.file))))
    assert.equal(ids.length,original.samples+original.warmup)
    const input=template.replace('@@INPUT@@',()=>JSON.stringify({ids,route:info.route,warmup:original.warmup}))
      .replace('@@APPLICATION@@',()=>script.toString())
    assert.equal(hash(input),group.input)
    return input
  }
  return {record,original,round}
}
function checked(report,original){
  assert(!report.error,report.error)
  assert.equal(hash(report.reference),original.reference)
  const n=original.samples+original.warmup
  assert.equal(report.delivered,n)
  assert.equal(report.draws,n)
  assert.equal(report.measuredEncodes,0)
  assert.equal(report.rows.length,n)
  assert.equal(report.clockCost.length,1000)
  assert(report.clockCost.every(x=>Number.isSafeInteger(x)&&x>=0))
  for(const numbers of report.rows){
    assert(numbers.length===4&&numbers.every(x=>Number.isSafeInteger(x)&&x>=0))
    assert(numbers[2]>0&&numbers[0]+numbers[1]+numbers[2]<=numbers[3]+2)
  }
  const measured=report.rows.slice(original.warmup)
  return {clockNs:stats(report.clockCost),render:stats(measured.map(r=>r[2])),dispatch:stats(measured.map(r=>r[3]))}
}
function system(){
  const total=cpus().reduce(([idle,sum],{times:t})=>[idle+t.idle,sum+Object.values(t).reduce((a,b)=>a+b,0)],[0,0])
  return {at:now(),load:loadavg(),total}
}

function collect(label,study,quick){
  const {record,original,round}=prepare(study,quick)
  assert.equal(process.platform+'-'+process.arch,'darwin-arm64')
  assert.equal(digest(vm),record.vm)
  const folder=dir(label)
  mkdirSync(folder)
  const work=mkdtempSync(join(root,'.work/apple-native-'))
  const data={label,study,quick,started:now(),files:files(),info:original.info,vm:record.vm,
    command:['node','standalone/lab/apple/compare.mjs',label,study,...quick?['--quick']:[]],
    host:{os:process.platform,arch:process.arch,release:release(),cpu:cpus()[0].model,cores:cpus().length,
      sdk:command('xcrun','--sdk','macosx','--show-sdk-version'),mac:command('sw_vers','-productVersion'),
      compiler:command('clang','--version').split('\n')[0]},programs:{},groups:[],passed:false}
  const save=()=>writeFileSync(join(folder,'run.json'),JSON.stringify(data,null,2)+'\n')
  save()
  try{
    for(const engine of pairs){
      const exe=join(work,engine)
      command('clang',...flags(engine),'-o',exe)
      const libraries=command('otool','-L',exe).split('\n').slice(1).map(x=>x.trim())
      assert(libraries.some(s=>s.includes('/JavaScriptCore.framework/'))===(engine==='jsc'))
      assert(!libraries.some(s=>s.includes('libnode')))
      data.programs[engine]={sha256:digest(exe),bytes:readFileSync(exe).length,libraries,flags:flags(engine)}
    }
    for(let i=0;i<original.rounds;i++){
      const input=round(i)
      const group={round:i,input:hash(input),file:'pair-'+i+'.json.gz',blocks:[]}
      try {group.power=command('/usr/bin/pmset','-g','batt').match(/drawing from '(.+?)'/)?.[1]??'unknown'}
      catch {group.power='unknown'}
      const raw={}
      for(const engine of order(i)){
        const before=system()
        const processResult=spawnSync(join(work,engine),[],{cwd:work,env:{PATH:'',LANG:'en_US.UTF-8',TZ:'UTC'},
          input,encoding:'utf8',timeout:120000,maxBuffer:16*1024**2})
        const after=system()
        const {error,signal,status,stdout,stderr}=processResult
        if(error)throw error
        assert.equal(signal,null)
        assert.equal(status,0,stderr?.slice(0,500))
        assert.match(stderr.trim(),/^\d+\.\d+$/)
        const cpuMs=Number(stderr)
        assert(cpuMs>0)
        const report=raw[engine]=JSON.parse(stdout)
        const phases=checked(report,original)
        group.blocks.push({engine,before,after,cpuMs,phases})
      }
      writeFileSync(join(folder,group.file),gzipSync(JSON.stringify(raw)))
      group.sha256=digest(join(folder,group.file))
      data.groups.push(group)
      save()
      console.log('Pair',i+1,'of',original.rounds,group.blocks.map(s=>[s.engine,s.phases.render.p50,s.phases.dispatch.p50]))
    }
    data.passed=true
  }catch(error){
    data.error=error.message.replaceAll(root,'<root>/').slice(0,500)
    throw error
  }finally{
    data.ended=now()
    save()
  }
}

export function auditNative(label,study,quick=false){
  const {record,original,round}=prepare(study,quick)
  const folder=dir(label)
  const data=json(join(folder,'run.json'))
  assert(data.passed&&data.label===label&&data.study===study&&data.quick===quick)
  assert.deepEqual(data.files,files())
  assert.deepEqual(data.info,original.info)
  assert.equal(data.vm,record.vm)
  for(const engine of pairs){
    const p=data.programs[engine]
    assert.deepEqual(p.flags,flags(engine))
    assert.equal(p.libraries.some(s=>s.includes('/JavaScriptCore.framework/')),engine==='jsc')
  }
  assert.equal(data.groups.length,original.rounds)
  const observations=[]
  let end=data.started
  const busy=[],load=[]
  for(const [i,g] of data.groups.entries()){
    assert.equal(g.round,i)
    assert.equal(g.input,hash(round(i)))
    assert.deepEqual(g.blocks.map(b=>b.engine),order(i))
    assert.equal(g.file,'pair-'+i+'.json.gz')
    const file=join(folder,g.file)
    assert.equal(digest(file),g.sha256)
    const raw=JSON.parse(gunzipSync(readFileSync(file)))
    const row={}
    for(const b of g.blocks){
      const {before:a,after:z}=b
      assert(a.at>=end && z.at>a.at)
      end=z.at
      const total=z.total[1]-a.total[1]
      if(total>0)busy.push(100*(1-(z.total[0]-a.total[0])/total))
      load.push(a.load[0])
      const t=checked(raw[b.engine],original)
      assert.deepEqual(b.phases,t)
      assert(Number.isFinite(b.cpuMs)&&b.cpuMs>0)
      row[b.engine]={cpuMs:b.cpuMs,clockNs:t.clockNs.p50,
        render50:t.render.p50,render95:t.render.p95,render99:t.render.p99,
        dispatch50:t.dispatch.p50,dispatch95:t.dispatch.p95,dispatch99:t.dispatch.p99}
    }
    observations.push(row)
  }
  assert(end<=data.ended)
  const by=f=>Object.fromEntries(Object.keys(observations[0].jsc).map(k=>[k,spread(observations.map(v=>f(v,k)))]))
  const times=Object.fromEntries(pairs.map(e=>[e,by((v,k)=>v[e][k])]))
  const ratio=by((v,k)=>v.quickjs[k]>0?v.jsc[k]/v.quickjs[k]:null)
  return {study,label,started:data.started,ended:data.ended,host:data.host,programs:data.programs,info:data.info,
    rounds:original.rounds,samples:original.samples,warmup:original.warmup,reference:original.reference,
    busy:spread(busy),load:spread(load),observations,times,jscOverQuickjs:ratio}
}

if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
  const [label,study,...extras]=process.argv.slice(2)
  assert(extras.every(v=>['--quick','--check'].includes(v)))
  const quick=extras.includes('--quick'),check=extras.includes('--check')
  if(!check)collect(label,study,quick)
  const result=auditNative(label,study,quick)
  const path=join(dir(label),'summary.json')
  if(check)assert.deepEqual(json(path),result)
  else writeFileSync(path,JSON.stringify(result,null,2)+'\n')
  console.table(Object.entries(result.times).map(([engine,t])=>({engine,render:t.render50.median,
    render95:t.render95.median,dispatch:t.dispatch50.median,processCPUms:t.cpuMs.median,clockNs:t.clockNs.median})))
}
