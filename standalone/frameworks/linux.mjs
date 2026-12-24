// Rebuild and compare production servers inside a fresh native Linux VM
// container. Network and filesystem isolation also cover npm and the builds.
// Only a one-way JSON stream brings the measured data back to the host.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {execFileSync,spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {mkdirSync,mkdtempSync,chmodSync,rmSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {make,label,path,stamp,hash,digest,json,replay,files,print,save} from '../vessel/shared.mjs'
import {failures} from '../bench/trials.mjs'
import {protocol} from './server.mjs'
import {tabIcon} from './projects.mjs'
import {report,verifyProgram} from './trials.mjs'
import {auditTiming} from './replay.mjs'
import {inputs,platform,image,toolchain,isolated,atomic} from './linux-inputs.mjs'
import {provenance,evidence,power,counters,utilization,saveRecord} from './collect.mjs'

const app='listening-room'
function policy(mode){
  const core=['vessel','node','blood','two']
  const full=[...core,'next','start','router-node','router']
  const [arms,rounds,samples,warmup,idleMs]={
    // At 100 Hz a 1,024-request static block can be below one CPU tick.
    // Lengthen the pilots too. Do not turn unobserved CPU into zero.
    probe:[core,1,4096,256,200],test:[full,1,4096,384,250],screen:[full,4,5000,512,500],
    study:[full,12,10000,1024,900],internal:[core,12,10000,1024,900]
  }[mode]
  return {mode,arms,rounds,samples,warmup,idleMs,pages:100,coldRounds:0,
    lanes:[['ssr',1],['ssr',32],['json',32],['static',32]]}
}
const command=mount=>['run','--rm','--platform',platform,'--read-only','--network','none',
  '--tmpfs','/tmp:rw,exec,nosuid,nodev,size=4294967296,mode=1777','--cap-drop','ALL',
  '--security-opt','no-new-privileges','--pids-limit','512','--user','65532:65532',
  '--mount','type=bind,source='+mount+',target=/input,readonly',image,'sh','-ec',
  'cd /tmp && tar -xzf /input/'+toolchain.archive+
  ' && export LD_LIBRARY_PATH=/tmp/node-v'+toolchain.version+'-linux-arm64/lib'+
  ' && cp /input/libatomic.so.1 "$LD_LIBRARY_PATH"/libatomic.so.1'+
  ' && export PATH=/tmp/node-v'+toolchain.version+'-linux-arm64/bin:/usr/bin:/bin && exec node /input/standalone/frameworks/linux-worker.mjs']
const depFiles=['linux.mjs','linux-inputs.mjs','linux-worker.mjs','trials.mjs','collect.mjs','replay.mjs']
function recordRun(r,dir){
  return data=>{
    const {type,data:v}=data
    if(type==='machine'){
      assert(!r.machine)
      r.machine=v.machine
      r.started=v.started
      console.log('Linux',r.machine.kernel,r.machine.arch,r.machine.node,r.machine.uid)
    }else if(type==='build'){
      assert(['vessel','next','router','start'].includes(v.id))
      assert(!r.apps[v.id])
      const {log,install,...info}=v
      const file=save(join(dir,v.id+'.txt'),install+'\n'+log+'\n')
      r.apps[v.id]={...info,log:digest(file)}
    }else if(type==='check')r.checks.push(v)
    else if(type==='round'){
      assert.equal(v.index,r.power.length)
      r.power.push({at:stamp(),source:power()})
    }else if(type==='process')r.processes.push(v)
    else if(type==='http'){
      const {row,raw}=v
      const {index,id,workload,concurrency}=row
      assert(r.test.arms.includes(id)&&r.test.lanes.some(([w,n])=>w===workload&&n===concurrency))
      assert(Number.isSafeInteger(index)&&index>=0&&index<r.test.rounds)
      const file='samples/'+[index,id,workload,concurrency].join('-')+'.json.gz'
      const bytes=Buffer.from(raw,'base64')
      assert.equal(hash(bytes),row.sha256)
      save(join(dir,file),bytes)
      const list=JSON.parse(gunzipSync(bytes))
      const busy=utilization(row.start,row.end)
      r.http.push({...row,...failures(list),busy,file})
      console.log(index+1,id,workload,concurrency,Math.round(row.okPerSecond),row.failed,'errors',Math.round(busy)+'% guest CPU')
    }else if(type==='complete'){
      assert(v.passed&&!r.ended)
      r.ended=v.ended
    }else throw Error('Unknown Linux record')
  }
}
async function collect(tag,pack,mode){
  const out=make(evidence(tag))
  mkdirSync(join(out,'samples'))
  mkdirSync(isolated,{recursive:true})
  const host=provenance()
  const r={tag,pack,image,platform,toolchain,test:policy(mode),command:['docker',...command('<input>')],
    source:host.source,host:host.machine,apps:{},checks:[],power:[],processes:[],http:[],browser:[],passed:false,
    prepared:stamp()}
  for(const name of depFiles){
    const f=join(import.meta.dirname,name)
    r.source[path(f)]=digest(f)
  }
  const write=()=>saveRecord(out,r)
  const base=mkdtempSync(join(isolated,'job-'))
  let child
  try{
    r.docker=execFileSync('docker',['info','--format','{{.OSType}}/{{.Architecture}} {{.NCPU}} {{.MemTotal}}'],{encoding:'utf8'}).trim()
    assert(/^linux\/(arm64|aarch64) /.test(r.docker),'Require native Linux ARM64')
    const {identity}=await inputs(pack,base)
    r.identity=identity
    for(const [f,v] of Object.entries(identity.included))r.source[f]=v
    const folder=join(base,'public')
    mkdirSync(folder)
    const icon=tabIcon(base)
    const req={identity,test:r.test,toolchain,icon:readFileSync(join(folder,'favicon.ico')).toString('hex')}
    r.request=digest(save(join(base,'request.json'),print(req)))
    r.icon=icon
    chmodSync(base,0o755)
    for(const f of files(base))chmodSync(join(base,f),0o644)
    r.before=counters()
    write()
    child=spawn('docker',command(base),{stdio:['ignore','pipe','pipe']})
    let log=''
    child.stderr.on('data',s=>{log=(log+s).slice(-4500);process.stderr.write(s)})
    const result=once(child,'close')
    const record=recordRun(r,out)
    const lines=createInterface({input:child.stdout,crlfDelay:Infinity})
    for await(const line of lines){
      record(JSON.parse(line))
      write()
    }
    const [status,signal]=await result
    r.after=counters()
    r.hostBusy=utilization(r.before,r.after)
    if(status!==0||signal||!r.ended)throw Error('Worker failed ('+status+') '+log)
    r.passed=true
  }catch(e){
    if(child&&child.exitCode==null)child.kill('SIGTERM')
    r.failure=e.stack.replaceAll(base,'<input>').slice(-4800)
    throw e
  }finally{
    r.finished=stamp()
    write()
    rmSync(base,{recursive:true,force:true})
  }
}
function verifyMachine(r){
  const m=r.machine
  assert(r.passed&&r.started<r.ended&&r.prepared<r.finished)
  assert.equal(r.hostBusy,utilization(r.before,r.after))
  assert.equal(m.node,'v'+toolchain.version)
  assert.deepEqual([m.platform,m.arch,m.uid],['linux','arm64',65532])
  assert.deepEqual(m.network,['lo'])
  assert(m.clk>=100&&m.page>=4096)
  assert.equal(r.platform,platform)
  assert(/^linux\/(arm64|aarch64) /.test(r.docker))
  assert.equal(r.image,image)
  assert.deepEqual(r.command,['docker',...command('<input>')])
  assert.deepEqual(r.toolchain,toolchain)
  assert.deepEqual(r.identity.atomic,atomic)
  const record=r.apps.vessel.binary
  assert.equal(record.host,r.identity.host)
  assert.match(record.sha256,/^[0-9a-f]{64}$/)
  assert.equal(r.identity.included['standalone/frameworks/linux-worker.mjs'],digest(join(import.meta.dirname,'linux-worker.mjs')))
  for(const k of Object.keys(r.apps)){
    assert(['vessel','router','start','next'].includes(k))
    const app=r.apps[k]
    assert.equal(app.versions.react,'19.3.1')
    assert.equal(app.source.pages,r.test.pages)
    assert.equal(app.log,digest(join(evidence(r.tag),k+'.txt')))
    if(k!=='vessel')assert.equal(app.lock,r.identity.locks[k])
  }
  for(const [id,pkg,version] of [['next','next','16.5.3'],['start','@tanstack/react-start','1.170.3'],['router','react-router','8.5.5']]){
    if(r.test.arms.includes(id))assert.equal(r.apps[id].versions[pkg],version)
  }
  for(const s of r.processes){
    const saved=s.startup.processes.map(p=>[p[0],p[5],p[6]])
    const expected=protocol(s.id)==='standalone'?app:s.id==='blood'?'vessel-linux-arm64':'node'
    assert.equal(saved.find(a=>a[0]===s.roles.listener)[2],expected)
    const blocks=r.http.filter(b=>b.id===s.id&&b.index===s.index)
    for(const t of [s.startup,s.idle.before,s.idle.after,...blocks.flatMap(b=>[b.before,b.after])]){
      assert.deepEqual(t.processes.map(p=>[p[0],p[5],p[6]]),saved)
      assert.equal(t.cpuMs,t.processes.reduce((sum,p)=>sum+p[2]+p[3],0)*1000/m.clk)
      assert.equal(t.rssMiB,t.processes.reduce((sum,p)=>sum+p[4],0)*m.page/1048576)
    }
  }
}
export function audit(tag){
  const dir=evidence(label(tag)),file=join(dir,'run.json'),r=json(file)
  assert.equal(tag,r.tag)
  replay(r.source)
  assert.deepEqual(r.test,policy(r.test.mode))
  verifyMachine(r)
  const commands=(id,argv,port)=>verifyProgram({id,exe:app,workers:id==='two'?2:undefined},argv,port)
  const stats=auditTiming(r,dir,{commands})
  return {tag,run:digest(file),pack:r.pack,archive:r.identity.archive,machine:r.machine,test:r.test,started:r.started,
    ended:r.ended,hostBusy:r.hostBusy,power:[...new Set(r.power.map(x=>x.source))],
    versions:Object.fromEntries(Object.entries(r.apps).map(([k,v])=>[k,v.versions])),binary:r.apps.vessel.binary,...stats}
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack='local',mode='test']=process.argv.slice(2)
  if(!pack.startsWith('--'))await collect(tag,pack,mode)
  report(audit(tag),pack==='--check')
}
