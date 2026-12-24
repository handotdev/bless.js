// Test-only, in-memory comparison. Run only with a trusted, locally built
// Listening Room app. node:vm supplies separate globals, not a security boundary.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs'
import {cpus,loadavg,release} from 'node:os'
import {join,resolve} from 'node:path'
import {crc32,gzipSync,gunzipSync} from 'node:zlib'
import {stats,validateHTML} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'
import {digest,root,json} from '../../tests/support.mjs'

const base=join(root,'standalone/evidence/bench')
const own=import.meta.dirname
const perm=[
  ['quickjs','v8','jitless'],['v8','jitless','quickjs'],['jitless','quickjs','v8'],
  ['quickjs','jitless','v8'],['jitless','v8','quickjs'],['v8','quickjs','jitless']
]
const stages=['modules','load','render','dispatch']
const args=['-mmacosx-version-min=15.0','-std=c11','-O3','-I.work/standalone/download/quickjs-0.18.0',
  'standalone/bench/engine.c','.work/standalone/lib/libvm.a','-lm']
const js=[
  "import {readFileSync} from 'node:fs'",
  "import {runInNewContext} from 'node:vm'",
  "const context={__clock:()=>performance.now()}",
  "await runInNewContext(readFileSync(0,'utf8'),context)",
  "process.stdout.write(context.__result)"
].join('\n')
const hash=s=>createHash('sha256').update(s).digest('hex')
const filename=label=>{
  assert(label && /^[a-zA-Z0-9_-]+$/.test(label))
  return join(base,label)
}
const sources=()=>Object.fromEntries(['engine-study.mjs','engine.c','engine-trial.js.in'].map(f=>[f,digest(join(own,f))]))
const plan=quick=>quick?{rounds:1,warmup:32,samples:50}:{rounds:12,warmup:1200,samples:2000}
const now=()=>new Date().toISOString()

function unpack(trial,quick) {
  const runFile=join(filename(trial),'run.json'),run=json(runFile)
  assert.equal(run.status,'checked')
  assert.equal(run.config.quick,quick)
  if(!quick)assert.equal(run.config.pages,100)
  assert.equal(run.savedExecutable,'standalone/artifacts/bench/'+trial+'/listening-room')
  const binary=readFileSync(join(root,run.savedExecutable))
  const executable=hash(binary),report=run.artifacts.standalone.executable
  assert.equal(executable,report.sha256)
  const at=binary.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(at>0 && binary.readUInt32LE(at+24)===1)
  const start=Number(binary.readBigUInt64LE(at+32)),size=Number(binary.readBigUInt64LE(at+40))
  assert(start>at && start+size<=binary.length)
  const data=binary.subarray(start,start+size)
  assert.equal(crc32(data),binary.readUInt32LE(at+48))
  const fields=[]
  for(let p=0;p<data.length;){
    const end=p+4+data.readUInt32LE(p)
    assert(end<data.length && data[end]===0)
    fields.push(data.subarray(p+4,end))
    p=end+1
  }
  assert.equal(fields.length,binary.readUInt32LE(at+28))
  const routes=fields[0].toString().split('\n').map(s=>s.split('\t'))
  const matches=routes.filter(([,kind,path])=>kind==='page'&&path==='/records/[slug]')
  assert.equal(matches.length,1)
  const route=matches[0][0],source=fields[1].toString()
  assert.equal(hash(source),hash(fields[1]))
  assert.equal(Buffer.byteLength(source),report.sizes.server)
  const info={trial,run:digest(runFile),executable,application:hash(source),bytes:report.sizes.server,route,
    js:report.js,react:run.host.versions.react,reactDOM:run.host.versions['react-dom']}
  const template=readFileSync(join(own,'engine-trial.js.in'),'utf8')
  const program=(ids,warmup)=>template.replace('@@INPUT@@',()=>JSON.stringify({ids,route,warmup}))
    .replace('@@APPLICATION@@',()=>source)
  return {program,info}
}

function sample(){
  const cpu={}
  for(const core of cpus())for(const [key,value] of Object.entries(core.times))cpu[key]=(cpu[key]??0)+value
  return {at:now(),load:loadavg(),cpu}
}

function study(label,trial,quick){
  const path=filename(label)
  const {info,program}=unpack(trial,quick)
  const {rounds,samples,warmup}=plan(quick)
  assert.equal(process.platform+'-'+process.arch,'darwin-arm64')
  const build=mkdtempSync(join(root,'.work/render-study-'))
  const direct=join(build,'direct')
  mkdirSync(path)
  const meta={quick,label,info,command:['node','standalone/bench/engine-study.mjs',label,trial,...(quick?['--quick']:[])],
    plan:plan(quick),sources:sources(),host:{node:process.version,v8:process.versions.v8,nodeDigest:digest(process.execPath),
      cpu:cpus()[0].model,cores:cpus().length,os:process.platform,release:release(),arch:process.arch},
    flags:args,vm:digest(join(root,args.at(-2))),compiler:execFileSync('clang',['--version'],{encoding:'utf8'}).split('\n')[0],
    groups:[],started:now(),passed:false}
  const save=()=>writeFileSync(join(path,'run.json'),JSON.stringify(meta,null,2)+'\n')
  save()
  execFileSync('clang',[...args,'-o',direct],{cwd:root})
  meta.host.instrument=digest(direct)
  let reference
  for(let i=0;i<rounds;i++){
    const order=perm[i%perm.length]
    const ids=Array.from({length:samples+warmup},()=>randomUUID())
    const input=program(ids,warmup)
    const group={round:i,order,input:hash(input),blocks:[]}
    try {
      group.power=execFileSync('/usr/bin/pmset',['-g','batt'],{encoding:'utf8'}).match(/drawing from '(.+?)'/)?.[1]??'unknown'
    } catch {group.power='unknown'}
    const data={ids,reports:{}}
    for(const engine of order){
      const command=engine==='quickjs'?direct:process.execPath
      const params=engine==='quickjs'?[]:[...(engine==='jitless'?['--jitless']:[]),'--input-type=module','-e',js]
      const before=sample()
      const output=execFileSync(command,params,{input,encoding:'utf8',cwd:build,maxBuffer:16*1024**2,timeout:120000,
        env:{PATH:'',LANG:'en_US.UTF-8',TZ:'UTC'},stdio:['pipe','pipe','pipe']})
      const after=sample()
      const body=JSON.parse(output)
      assert(!body.error,body.error+' '+body.stack)
      reference??=body.reference
      assert.equal(body.reference,reference)
      checkBlock(body,ids,warmup)
      data.reports[engine]=body
      group.blocks.push({engine,before,after})
    }
    group.file='round-'+i+'.json.gz'
    writeFileSync(join(path,group.file),gzipSync(JSON.stringify(data)))
    group.digest=digest(join(path,group.file))
    meta.groups.push(group)
    save()
    console.log(label,i+1,'/',rounds,order.join(' '))
  }
  meta.finished=now()
  meta.passed=true
  save()
}

function checkBlock(row,ids,warmup) {
  assert.equal(row.rows.length,ids.length)
  assert.equal(row.draws,ids.length)
  assert.equal(row.delivered,ids.length)
  assert.equal(row.measuredEncodes,0,'UTF-8 encoding entered measured interval')
  assert.equal(row.clockCost.length,1000)
  assert(row.clockCost.every(x=>x>=0&&Number.isSafeInteger(x)))
  assert(row.reference.includes('@@UUID@@'))
  assert.equal(validateHTML(row.reference.replaceAll('@@UUID@@',ids[0]),'blue-hour'),ids[0])
  for(const v of row.rows) {
    assert(v.length===stages.length && v.every(x=>x>=0&&Number.isSafeInteger(x)))
    assert(v[2]>0 && v[3]+2>=v[0]+v[1]+v[2],'Inconsistent trace')
  }
  const measured=row.rows.slice(warmup)
  return Object.fromEntries([...stages.map((s,i)=>[s,stats(measured.map(r=>r[i]))]),['clockNs',stats(row.clockCost)]])
}

export function engineStudy(label,trial,quick=false){
  const path=filename(label)
  const meta=json(join(path,'run.json'))
  const {info,program}=unpack(trial,quick)
  assert(meta.passed && meta.label===label && meta.quick===quick)
  assert.deepEqual(meta.info,info)
  assert.deepEqual(meta.sources,sources())
  assert.deepEqual(meta.plan,plan(quick))
  assert.deepEqual(meta.flags,args)
  const {rounds,samples,warmup}=meta.plan
  assert.equal(meta.groups.length,rounds)
  const blocks=[],seen=new Set(),busy=[],load=[]
  let previous=meta.started,reference
  for(const [i,g] of meta.groups.entries()){
    assert.equal(g.round,i)
    assert.deepEqual(g.order,perm[i%perm.length])
    assert.deepEqual(g.blocks.map(b=>b.engine),g.order)
    assert.equal(g.file,'round-'+i+'.json.gz')
    const file=join(path,g.file)
    assert.equal(digest(file),g.digest)
    const {ids,reports}=JSON.parse(gunzipSync(readFileSync(file)))
    assert.equal(ids.length,samples+warmup)
    assert.deepEqual(Object.keys(reports),g.order)
    for(const id of ids){
      assert.match(id,/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
      assert(!seen.has(id))
      seen.add(id)
    }
    assert.equal(g.input,hash(program(ids,warmup)))
    const block={}
    for(const {engine,before,after} of g.blocks){
      assert(previous<=before.at && before.at<after.at)
      previous=after.at
      const total=Object.keys(before.cpu).reduce((s,key)=>s+after.cpu[key]-before.cpu[key],0)
      if(total>0)busy.push(100*(1-(after.cpu.idle-before.cpu.idle)/total))
      load.push(before.load[0])
      const r=reports[engine]
      reference??=r.reference
      assert.equal(reference,r.reference)
      block[engine]=checkBlock(r,ids,warmup)
    }
    blocks.push(block)
  }
  assert(previous<=meta.finished)
  const fields=[...stages,'clockNs']
  const summarize=project=>Object.fromEntries(fields.map(f=>[f,Object.fromEntries(['p50','p95','p99']
    .map(k=>[k,spread(blocks.map(b=>project(b,f,k)))]))]))
  const times=Object.fromEntries(perm[0].map(engine=>[engine,summarize((b,f,k)=>b[engine][f][k])]))
  const ratios={}
  for(const [left,right] of [['quickjs','v8'],['quickjs','jitless'],['jitless','v8']]){
    ratios[left+'Over'+right]=summarize((b,f,k)=>b[right][f][k]===0?null:b[left][f][k]/b[right][f][k])
  }
  return {label,info,started:meta.started,ended:meta.finished,host:meta.host,rounds,warmup,samples,reference:hash(reference),
    busy:spread(busy),load:spread(load),power:[...new Set(meta.groups.map(g=>g.power))],times,ratios}
}

if(process.argv[1] && resolve(process.argv[1])===import.meta.filename){
  const [label,trial,...options]=process.argv.slice(2)
  assert(options.every(o=>['--quick','--check'].includes(o)))
  const quick=options.includes('--quick')
  if(!options.includes('--check'))study(label,trial,quick)
  const result=engineStudy(label,trial,quick)
  console.table(Object.entries(result.times).map(([engine,s])=>({engine,
    dispatch:s.dispatch.p50.median,render:s.render.p50.median,p95:s.render.p95.median,
    load:s.load.p50.median,clockNs:s.clockNs.p50.median})))
  console.log('Audited',result.rounds*result.samples*3,'measured SSR calls from',result.info.executable)
}
