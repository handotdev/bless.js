// Paired pressure test of a socket policy, separate from the SDK scoreboard.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {execFileSync} from 'node:child_process'
import {chmodSync,mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {round} from '../../../bench/http.mjs'
import {shopStats,shopColumns} from '../../bench/shop-traffic.mjs'
import {artifacts,root,digest,hash,stamp,replace,label,evidence,save,make,print,json,text,recording,replay,copy} from '../../vessel/shared.mjs'
import {receipt,runtime,verifyHost} from '../../vessel/native.mjs'
import {assemble} from '../../vessel/executable.mjs'
import {extract} from '../../frameworks/io.mjs'

const here=import.meta.dirname,host='backlog-host-01'
const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const platform=['darwin-arm64','linux-arm64']
const input=t=>join(artifacts,t,'record-shop')
const dir=tag=>join(evidence,'../bench',label(tag))
const entry='standalone/bench/shop-client.mjs'
const args=t=>t===platform[0]?['node',entry]:
  ['docker','run','--rm','--init','--pull=never','--network','none','--read-only','--user','65532:65532','--platform','linux/arm64',
    '--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit','128','--memory','768m',
    '--tmpfs','/tmp:rw,nosuid,nodev,noexec,size=134217728,mode=1777',
    '--mount','type=bind,src=<input>,dst=/app,readonly','--workdir','/app',image,'node',entry]
function design(mode,target,exe){
  assert(platform.includes(target)&&['test','study'].includes(mode))
  const pilot=mode==='test',rounds=pilot?1:12
  const lanes=[[1,1],[1,4],[1,32],[4,32]],blocks=[]
  for(let round=0;round<rounds;round++){
    for(let i=0;i<lanes.length;i++){
      const lane=(i+Math.floor(round/2))%lanes.length
      const [workers,clients]=lanes[lane]
      const order=(round+lane)%2?['queue','release']:['release','queue']
      for(const id of order)blocks.push({index:blocks.length,round,clients,workers,id})
    }
  }
  return {mode,target,exe,lanes,rounds,blocks,warmup:pilot?640:1280,count:pilot?1280:10240,active:pilot?1280:5120}
}
function identity(target,base){
  const {log,source}=recording()
  const files=['bench/http.mjs','bench/fixture.mjs','bench/system.mjs','bench/meter.c','bench/shared/poster.svg','standalone/tests/service.mjs',
    ...['after-rain','melt-index','blue-hour','soft-focus'].map(x=>'examples/shop/public/sleeves/'+x+'.svg')]
  for(const f of files){
    const file=log(join(root,f))
    if(base)copy(file,join(base,f))
  }
  const execution=join(evidence,'backlog/backlog-check-01',target+'.json')
  for(const f of [import.meta.filename,input(target),execution,receipt(host,target),receipt('release-01',target),
    join(here,'../../frameworks/io.mjs'),join(here,'../../vessel/executable.mjs'),join(here,'../../vessel/shared.mjs')])log(f)
  const get=name=>text(log(join(root,'standalone/bench',name+'.mjs'))).replaceAll('application/vnd.bless+json','application/vnd.vessel+json')
  const tests=json(execution),meta=json(receipt(host,target))
  assert.equal(meta.variant,'backlog')
  assert(tests.passed&&tests.job===host&&tests.origin.template===meta.info.sha256)
  const head=get('soak').split('export async function mixedRun')[0]
  assert(head.endsWith('}\n\n'))
  const programs={
    'shop-client.mjs':text(log(join(here,'shop-client.mjs'))),
    'shop-traffic.mjs':get('shop-traffic'),
    'faults.mjs':replace(head,'async function probes(','export async function probes(')
  }
  const generated={}
  for(const [file,body] of Object.entries(programs)){
    generated[file]=hash(body)
    if(base)save(join(base,'standalone/bench',file),body)
  }
  return {source,generated,template:meta.info.sha256,release:digest(input(target)),payload:hash(extract(input(target)).data)}
}
function run(tag,target,mode){
  const out=make(dir(tag))
  const base=mkdtempSync(join(tmpdir(),'vessel-shop-write-'))
  const r={tag,target,started:stamp(),passed:false,columns:shopColumns,blocks:[]}
  try{
    chmodSync(base,0o755)
    r.origin=identity(target,base)
    const release=copy(input(target),join(base,'release')),queue=join(base,'queue')
    const info=verifyHost(host,target).info
    assert.equal(info.sha256,r.origin.template)
    assemble(join(runtime(host,target),'vessel'),queue,extract(release),target===platform[0],info)
    assert.equal(hash(extract(queue).data),r.origin.payload)
    for(const f of [queue,release])chmodSync(f,0o555)
    const exe={release:digest(release),queue:digest(queue)}
    r.plan=design(mode,target,exe)
    save(join(base,'plan.json'),print(r.plan))
    r.command=args(target)
    const command=r.command.map((v,i)=>i===0&&v==='node'?process.execPath:v.replace('<input>',base))
    let received
    try{
      received=execFileSync(command[0],command.slice(1),{cwd:base,encoding:'utf8',timeout:1200000,maxBuffer:110<<20,stdio:['ignore','pipe','inherit']})
    }catch(e){
      if(e.stdout)save(join(out,'partial.ndjson'),e.stdout)
      throw Error('Trial exited with '+e.status+' '+(e.signal??''))
    }
    const rows=received.trim().split('\n')
    r.initial=JSON.parse(rows.shift())
    r.finish=JSON.parse(rows.pop())
    assert(r.finish.passed)
    for(const line of rows){
      const {record,compressed}=JSON.parse(line)
      const f='samples/'+record.index+'.json.gz'
      r.blocks.push({...record,file:f,sha:digest(save(join(out,f),Buffer.from(compressed,'base64')))})
    }
    for(const [id,h] of Object.entries(exe))assert.equal(digest(join(base,id)),h)
    r.passed=true
  }finally{
    r.ended=stamp()
    save(join(out,'run.json'),print(r))
    rmSync(base,{recursive:true,force:true})
  }
}
function inspect(rows,clients,count){
  assert.equal(rows.length,count)
  const each=count/clients
  assert.equal(each%20,0)
  for(let i=0;i<count;i++){
    const [t,kind,status,a,b,c,size,cache,reused]=rows[i]
    assert.equal(rows[i].length,shopColumns.length)
    assert.equal(status,200)
    assert(t>=0&&Number.isFinite(t)&&a>=0&&a<=b&&b<=c&&Number.isFinite(c))
    assert(Number.isSafeInteger(size)&&size>0)
    assert.equal(typeof reused,'boolean')
    if(i%each)assert(t+.001>=rows[i-1][0]+rows[i-1][5])
    if(i%each>=20)assert.equal(kind,rows[i-20][1])
    if(['saved','saved-nav'].includes(kind))assert.equal(cache,'fresh')
    if(['signed-detail','search'].includes(kind))assert.equal(cache,'bypass')
    if(['catalog','catalog-nav','detail','detail-nav'].includes(kind))assert(['miss','hit','coalesced'].includes(cache))
  }
  const result=shopStats(rows)
  assert.equal(result.counts.pick,count/10)
  assert.equal(Object.keys(result.counts).length,12)
  return result
}
export function audit(tag){
  const out=dir(tag),f=join(out,'run.json'),r=json(f)
  const {target,plan,initial,finish,blocks}=r
  assert.equal(tag,r.tag)
  assert(r.passed&&finish.passed&&finish.ended>initial.started&&r.ended>r.started)
  assert.deepEqual(r.columns,shopColumns)
  assert.equal(initial.target,target)
  if(target===platform[1])assert.equal(initial.settings.uid,65532)
  assert.deepEqual(r.command,args(target))
  assert.deepEqual(plan,design(plan.mode,target,plan.exe))
  assert.equal(blocks.length,plan.blocks.length)
  assert.deepEqual(r.origin,identity(target))
  replay(r.origin.source)
  assert.equal(plan.exe.release,r.origin.release)
  assert.notEqual(plan.exe.queue,plan.exe.release)
  assert.match(plan.exe.queue,/^[a-f0-9]{64}$/)
  const verified=blocks.map((b,i)=>{
    const spec=plan.blocks[i]
    for(const [k,v] of Object.entries(spec))assert.equal(b[k],v)
    assert.equal(b.file,'samples/'+i+'.json.gz')
    const blob=readFileSync(join(out,b.file))
    assert.equal(hash(blob),b.sha)
    const {rows,live}=JSON.parse(gunzipSync(blob))
    const timed=inspect(rows,b.clients,plan.count),recovery=inspect(live,32,plan.active)
    assert.equal(b.closed,64)
    assert.equal(b.users,32)
    assert.deepEqual(b.fault,{cycle:i+1,expected:[400,404,500],cancelled:1,delayed:1,paused:1,recovered:1,invalidations:1})
    assert.deepEqual(b.database,{integrity:'ok',foreign:0,picks:32,sessions:32,restored:32})
    assert(Math.max(...rows.map(v=>v[0]+v[5]))<=b.elapsed+.001)
    assert(Math.max(...live.map(v=>v[0]+v[5]))<=b.elapsedRecovery+.001)
    const {before,after}=b
    assert.equal(before.processes.length,1)
    assert.equal(after.processes.length,1)
    assert.equal(before.processes[0][0],after.processes[0][0])
    assert(after.rssMiB>0&&after.cpuMs>=before.cpuMs)
    const idle=b.b[0]-b.a[0],nonidle=b.b[1]-b.a[1]
    assert(idle>=0&&nonidle>=0&&idle+nonidle>0)
    return {...spec,timed,recovery,rate:round(1000*plan.count/b.elapsed),cpu:round(1000*(after.cpuMs-before.cpuMs)/plan.count),
      busy:round(100*nonidle/(idle+nonidle)),rss:after.rssMiB}
  })
  return {tag,target,plan,blocks:verified,run:digest(f),requests:blocks.length*plan.count,
    active:blocks.length*plan.active,errors:0,columns:shopColumns,settings:initial.settings}
}
if(process.argv[1]===import.meta.filename){
  const [tag,target,mode]=process.argv.slice(2)
  if(target!=='--check')run(tag,target,mode)
  const result=audit(tag),file=join(dir(tag),'summary.json')
  if(target!=='--check')save(file,print(result))
  assert.deepEqual(json(file),result)
  console.log('Verified',result.tag,result.requests,'timed responses and',result.active,'during recovery across',result.blocks.length,'blocks')
}
