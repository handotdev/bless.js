import assert from 'node:assert/strict'
import {execFileSync,execFile,spawn} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {chmodSync,copyFileSync,cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import net from 'node:net'
import {basename,join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {parseArgs,promisify} from 'node:util'
import {gzipSync} from 'node:zlib'
import {localTLS} from './trust.mjs'
import {bridge} from './loopback.mjs'
import {mixedRun,verifyRestart,completeSoak} from '../bench/soak.mjs'

const {values:{target,app,binary,out,observe,observer,quick,workers,soak}}=parseArgs({options:{
  target:{type:'string',default:'linux-arm64'}, app:{type:'string',default:'record-shop'},
  binary:{type:'string'},out:{type:'string'},observe:{type:'boolean'},quick:{type:'boolean'},workers:{type:'string',default:'1'},
  soak:{type:'string'},observer:{type:'string'}
}})
assert(['linux-arm64','linux-x64'].includes(target))
assert(['record-shop','greetings-full','dynamic-hello','starter','docs','landing','stress'].includes(app))
assert(Number.isInteger(+workers) && +workers>0 && +workers<=16)
assert(!observe || app==='record-shop')
assert(!observer || (observe && ['linux-arm64','linux-x64'].includes(observer)))
assert(!soak || (!observe && app==='record-shop' && Number.isInteger(+soak) && +soak>=6))
const platform=target==='linux-x64'?'linux/amd64':'linux/arm64'
const root=resolve(import.meta.dirname,'../..')
const work=join(root,'.work/standalone',target)
const source=resolve(binary??join(root,'standalone/artifacts',target,app))
const output=resolve(out??join(root,'standalone/evidence',target,app+(observe?'-trace':'')+'.json'))
mkdirSync(resolve(output,'..'),{recursive:true})
// The compiler replaces the output directory. Keep bind mounts outside of
// it so the Docker Desktop file share never follows an older directory.
const scratch=mkdtempSync(join(root,'.work/standalone',soak?'endurance-'+target+'-':'isolation-')), context=join(scratch,'context')
const files=join(scratch,'data')
const shop=app==='record-shop'
const tag='bless-check-'+randomUUID()
const exe='/bin/renamed-app'
const testClient='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const opts=['--read-only','--user','65532:65532','--security-opt','no-new-privileges','--cap-drop=ALL']
const ctx=import.meta.dirname
const sha=data=>createHash('sha256').update(data).digest('hex')
const docker=(...args)=>execFileSync('docker',args,{maxBuffer:64*1024*1024,timeout:120000,stdio:['pipe','pipe','pipe']})
const cli=(...args)=>docker(...args).toString().trim()
const attempt=(...args)=>{ try {return cli(...args)} catch {return ''} }
const report={started:new Date(),target,platform,app,workers:+workers,observe:!!observe,quick:!!quick,
  binarySha256:sha(readFileSync(source)),bytes:readFileSync(source).length,
  driverSha256:sha(readFileSync(import.meta.filename)),passed:false}
let id,relay,mux,relayClosed,origin,endurance
async function processSample() {
  // The observer joins only the PID namespace. Leave the traffic relay live
  // while the observer runs so the samples do not stall the load generator.
  const args=['run','--rm','--pull=never',...opts,'--pid','container:'+id,'--network','none',
    testClient,'node','--input-type=module','-e',readFileSync(join(ctx,'measure.mjs'),'utf8')]
  const {stdout}=await promisify(execFile)('docker',args,{timeout:12000})
  return JSON.parse(stdout)
}
const cleanup=()=>{
  if (relay) {mux?.stop(); relay.stdin.end(); attempt('stop','-t','2',tag+'-client'); relay=undefined}
  if (id) {attempt('stop','-t','4',id);attempt('rm',id);id=undefined}
}
const firstPort=async()=>{
  const s=net.createServer()
  s.listen(0,'127.0.0.1')
  await once(s,'listening')
  const p=s.address().port
  await new Promise(fn=>s.close(fn))
  return p
}
const tls=app==='stress'?await localTLS(scratch):null
const oracle=app==='greetings-full'?await firstPort():tls?.port??0
async function launch() {
  id=cli('run','--platform',platform,'-d',...opts,'--network','none','--pids-limit','48','-e','BLESS_WORKERS='+workers,...(tls?.args??[]),
    '--memory','384m','-e','BLESS_TEST=1','-e','BLESS_TEST_PORT=9001',
    ...(shop||observe?['--mount',`type=bind,src=${files},target=/data`]:[]),
    ...(soak && !report.container?['-e','BLESS_METRICS_FILE=/data/metrics.jsonl']:[]),
    ...(shop?['-e','BLESS_SHOP_DB=/data/new/catalog.sqlite']:[]),tag)
  for(let i=0;i<60;i++) {
    if(cli('logs',id).includes('READY 8080')) break
    if(cli('inspect','-f','{{.State.Running}}',id)!=='true'||i===59)
      throw Error('Startup failed '+cli('logs',id)+' '+cli('inspect','-f','{{json .State}}',id))
    await wait(100)
  }
  const state=JSON.parse(cli('inspect',id))[0]
  assert.equal(state.HostConfig.ReadonlyRootfs,true)
  assert.equal(state.HostConfig.NetworkMode,'none')
  assert.equal(state.Config.User,'65532:65532')
  assert.deepEqual(state.Mounts.map(m=>m.Destination),shop||observe?['/data']:tls?['/data/ca.pem']:[])
  if (tls)assert.equal(state.Mounts[0].RW,false)
  report[report.container ? 'restartContainer' : 'container']={image:state.Image,user:state.Config.User,rootReadOnly:state.HostConfig.ReadonlyRootfs,
    network:state.HostConfig.NetworkMode,mounts:state.Mounts.map(m=>m.Destination),path:state.Path,args:state.Args}
  relay=spawn('docker',['run','--name',tag+'-client','--rm','--pull=never','-i',...opts,'--network','container:'+id,
    '-e','BLESS_TEST_RELAY=inside',testClient,'node','--input-type=module','-e',readFileSync(join(ctx,'loopback.mjs'),'utf8')],
    {stdio:['pipe','pipe','pipe']})
  relayClosed=once(relay,'close')
  let log=''
  relay.stderr.on('data',buf=>{log+=buf})
  relay.stdin.on('error',()=>{})
  for(let i=0;!log.includes('DRIVER READY');i++) {
    if (relay.exitCode!==null || i>160) throw Error('Test client failed '+log.slice(-1000))
    await wait(75)
  }
  mux=await bridge(relay.stdout,relay.stdin,true,0,oracle)
  origin='http://127.0.0.1:'+mux.port
}
async function stop() {
  mux.stop()
  const [code]=await Promise.race([relayClosed,wait(8000,[],{ref:false})])
  assert.equal(code,0)
  relay=undefined
  if (observe) {
    // strace is PID 1 in the observation variant. Forward TERM to its traced app.
    const child=cli('top',id,'-eo','pid,ppid,comm').split('\n').slice(1)
    report.traceProcesses=child
    const trace=readFileSync(join(files,'syscalls'),'utf8')
    const pid=trace.match(/^(\d+)\s+execve\("\/bin\/renamed-app"/m)?.[1]
    assert(pid,'Expected traced exec of the application')
    cli('run','--rm','--pull=never',...opts,'--pid','container:'+id,'--network','none',testClient,'node','-e',`process.kill(${Number(pid)},"SIGTERM")`)
    for (let i=0;i<45 && cli('inspect','-f','{{.State.Running}}',id)==='true';i++) await wait(100)
  }
  cli('stop','-t','5',id)
  const result=JSON.parse(cli('inspect','-f','{{json .State}}',id))
  report[report.exit ? 'restartExit' : 'exit']={code:result.ExitCode,oom:result.OOMKilled}
  assert.equal(result.ExitCode,0,'Expected graceful termination')
  assert.equal(result.OOMKilled,false)
  assert.equal(cli('diff',id),'')
  cli('rm',id)
  id=undefined
}
function verifyFiles() {
  const archive=docker('export',id)
  const tar=(...args)=>execFileSync('tar',args,{input:archive,maxBuffer:64*1024*1024})
  const list=tar('-tf','-').toString().trim().split('\n')
  const items=list.filter(s=>!s.endsWith('/'))
  ;(report.restartContainer??report.container).files=items
  assert.equal(sha(tar('-xOf','-',exe.slice(1))),report.binarySha256)
  if (tls) assert.equal(tar('-xOf','-','data/ca.pem').length,0)
  if (!observe) {
    for (const s of items) {
      assert(s===exe.slice(1) || (tls && s==='data/ca.pem') || /^lib(64)?\/(.+\/)?(ld-linux-.*\.so\.\d+|lib[cmz]\.so\.\d+)$/.test(s) ||
        /^(dev\/console|etc\/(hosts|hostname|mtab|resolv.conf)|\.dockerenv)$/.test(s),'Unexpected file in serving image '+s)
    }
  }
}
async function get(path,options={}) {
  const r=await fetch(origin+path,{...options,signal:AbortSignal.timeout(11000)})
  assert.equal(r.status,200,path+' '+r.status)
  assert.equal(r.headers.get('x-bless-engine'),'standalone')
  return r
}
async function save(slug) {
  const response=await get('/api/records',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slug,saved:true})})
  assert.deepEqual((await response.json()).picks,[slug])
  const cookie=response.headers.get('set-cookie')?.split(';')[0]
  assert.match(cookie,/^runout=[0-9a-f]{48}$/)
  return {cookie,slug}
}
async function readSessions(users) {
  for (const {slug,cookie} of [...users,{}]) {
    const result=await get('/api/records',{headers:cookie?{cookie}:{}})
    assert.deepEqual((await result.json()).picks,slug?[slug]:[])
  }
}
function inspect() {
  report.processes=cli('top',id,'-eo','pid,ppid,comm,args').split('\n').slice(1)
  assert.equal(report.processes.length,1)
  const info=JSON.parse(cli('run','--rm','--pull=never',...opts,'--pid','container:'+id,'--network','container:'+id,
    testClient,'node','--input-type=module','-e',readFileSync(join(ctx,'inspect.mjs'),'utf8')))
  report.live=info
  assert.equal(info.cwd,'/elsewhere')
  assert.equal(info.status.NoNewPrivs,'1')
  assert.equal(Number(info.status.CapEff),0)
  assert(info.mappings.some(m=>m.includes('renamed-app')))
  assert(!info.mappings.some(m=>/libnode|node_modules|javascriptcore|deno|bun\.so/.test(m)))
  // /proc/net/tcp lists sockets owned by every participant in this netns,
  // including the driver's private oracle. Match socket inodes to PID 1.
  assert(Array.isArray(info.files),'File descriptor inspection required')
  const listeners=info.tcp.filter(t=>t.state==='0A' && info.files.includes('socket:['+t.inode+']'))
  assert.equal(listeners.length,1)
  assert(listeners[0].local.endsWith(':1F90'))
  assert(info.tcp.filter(t=>t.state==='0A' && t!==listeners[0]).every(t=>t.local==='0100007F:2329'))
  assert(info.tcp.every(t=>t.remote.startsWith('0100007F:')||t.remote==='00000000:0000'))
}
async function chromium() {
  const browserOut=output.replace(/\.json$/,'.browser.json')
  const extra=['starter','docs','landing'].includes(app)
  const script=join(ctx,'../tests/',extra?'extras.mjs':shop?'shop.mjs':'browser.mjs')
  const child=spawn(process.execPath,[script,'--origin='+origin,'--out='+browserOut,
      ...(app==='dynamic-hello'?['--hello']:extra?['--app='+app]:[])],
    {stdio:'inherit',env:{...process.env,BLESS_ORACLE_PORT:String(oracle)}})
  const [code]=await once(child,'close')
  assert.equal(code,0,'External Chrome run failed')
  report.browser=basename(browserOut)
  assert.equal(JSON.parse(readFileSync(browserOut)).passed,true)
}
function checkTrace() {
  const raw=readFileSync(join(files,'syscalls'),'utf8')
  writeFileSync(output.replace(/\.json$/,'.syscalls.gz'),gzipSync(raw))
  const lines=raw.split('\n')
  const filter=pattern=>lines.filter(line=>pattern.test(line))
  const exec=filter(/\bexecve(at)?\(/)
  const clones=filter(/\b(v?fork|clone3?)\(/).filter(s=>!/ = -1 /.test(s))
  const paths=[...new Set(filter(/\bopen(at|at2)?\(/).map(line=>line.match(/"([^"]*)"/)?.[1]).filter(Boolean))].sort()
  const attempts=filter(/\b(open(at|at2)?|mkdir(at)?|unlink(at)?|rename(at2?)?)\(/)
    .filter(line=>/O_WRONLY|O_RDWR|O_CREAT|\b(mkdir(at)?|unlink(at)?|rename(at2?)?)\(/.test(line))
  const writes=[...new Set(attempts.filter(line=>!line.includes('= -1 '))
    .flatMap(line=>[...line.matchAll(/"([^"]*)"/g)].map(m=>m[1])))].sort()
  report.trace={exec,clones,paths,writes,denied:attempts.filter(s=>s.includes('= -1 ')),binds:filter(/\bbind\(/),connections:filter(/\bconnect\(/),sha256:sha(raw)}
  // Rosetta can re-enter the same executable, with the same PID and argv,
  // before opening any library. Reject any other image or late exec.
  assert(exec.length>0)
  assert(exec.every(s=>/^\d+\s+execve\("\/bin\/renamed-app", \["\/bin\/renamed-app", "--host", "0\.0\.0\.0"\], .+\) = 0$/.test(s)))
  if(report.emulation && target==='linux-x64' && report.observer==='linux-arm64' && exec.length===2) {
    assert.equal(exec[0].split(' ')[0],exec[1].split(' ')[0])
    assert.equal(lines.indexOf(exec[0]),0)
    assert.match(lines[1],/^\d+\s+faccessat\(AT_FDCWD, "\/proc\/self\/exe", F_OK\) = 0$/)
    assert.equal(lines[2],exec[1])
    report.trace.samePidReentry=true
  } else assert.equal(exec.length,1)
  assert(report.trace.binds.some(s=>s.includes('sin_port=htons(8080)')))
  assert(writes.some(path=>path.endsWith('catalog.sqlite')))
  assert(!filter(/\bsyscall_0x/).length,'Undecoded system calls')
  assert(clones.every(s=>s.includes('CLONE_THREAD')))
  assert(writes.every(path=>path.startsWith('/data/')))
  assert(!paths.some(path=>/node_modules|\/tmp\/|\.bless|\/home\/|\.m?js$|\.tsx?$/.test(path)))
  assert.equal(report.trace.connections.length,0)
}
try {
  report.docker=cli('version','--format','{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}')
  report.emulation=!report.docker.endsWith(platform)
  mkdirSync(context); mkdirSync(files); chmodSync(files,0o777)
  cpSync(join(work,'runtime'),join(context,'runtime'),{recursive:true})
  if (observe) {
    // Trace kernel calls with a tracer native to the Linux host. A translated
    // x86 tracer may decode the arm64 kernel registers incorrectly.
    report.observer=observer??(report.docker.endsWith('/arm64')?'linux-arm64':report.docker.endsWith('/amd64')?'linux-x64':target)
    const audit=join(root,'.work/standalone',report.observer,'audit')
    report.observerSha256=sha(readFileSync(join(audit,'strace')))
    cpSync(audit,join(context,'audit'),{recursive:true})
  }
  copyFileSync(source,join(context,'app'))
  if (tls) writeFileSync(join(context,'empty'),'')
  cli('build','--network=none','--platform',platform,'-q','--target',observe?'observe':tls?'trust':'serving',
    '-f',join(ctx,'Dockerfile'),'-t',tag,context)
  console.log('Testing',target,app,report.binarySha256)
  await launch()
  verifyFiles()
  const path=shop?'/records/blue-hour':app.includes('hello')||app==='greetings-full'?'/hello/'+randomUUID():'/'
  const html=await (await get(path)).text()
  assert.match(html,/<html/i)
  if(shop) assert.match(html,/Blue Hour/)
  if(path.startsWith('/hello/')) assert(html.includes(path.slice(7)))
  report.freshRequest=true
  if(tls) report.tls=await tls.check(origin)
  else if(!quick && !observe) await chromium()
  if(!observe) inspect()
  else await (await get('/runout.svg')).arrayBuffer()
  const users=shop?[await save('blue-hour'),await save('melt-index')]:[]
  if(shop) { assert.notEqual(users[0].cookie,users[1].cookie); await readSessions(users) }
  if(soak) {
    const path=output.replace(/\.json$/,'.soak.json')
    report.soak=basename(path)
    endurance=await mixedRun({origin,seconds:+soak,sample:processSample,workers:+workers,target,output:path,digest:report.binarySha256})
  }
  await stop()
  report.dataFiles=readdirSync(files,{recursive:true}).sort()
  const verifyData = list=>assert(list.every(path=>/^(new|new\/catalog\.sqlite(?:-wal|-shm)?)$/.test(path) ||
    (soak && path==='metrics.jsonl') || (observe && path==='syscalls')), 'Unexpected application data '+list.join(', '))
  verifyData(report.dataFiles)
  if(observe) checkTrace()
  else if(shop) {
    assert(existsSync(join(files,'new/catalog.sqlite')))
    await launch()
    verifyFiles()
    assert.deepEqual(report.restartContainer.files.slice().sort(),report.container.files.slice().sort())
    await readSessions(users)
    if(soak)await verifyRestart(origin,endurance)
    await stop()
    report.restartFiles=readdirSync(files,{recursive:true}).sort()
    verifyData(report.restartFiles)
    if(soak)await completeSoak(endurance,join(files,'metrics.jsonl'),join(files,'new/catalog.sqlite'))
    report.restart=true
  } else assert.deepEqual(report.dataFiles,[])
  report.passed=true
  console.log('Passed',platform,app,observe?'syscall inspection':'one-file runtime')
} catch (error) {
  report.failure=error.message.slice(0,360).replaceAll(scratch,'<work>')
  if (error.stderr) console.error(error.stderr.toString().slice(-750))
  if(id) {
    const logs=spawnSyncLogs(id)
    if(logs) console.error(logs.slice(-900))
  }
  if(soak && existsSync(join(files,'metrics.jsonl')) && !existsSync(output+'.failed.vm.gz'))
    writeFileSync(output+'.failed.vm.gz',gzipSync(readFileSync(join(files,'metrics.jsonl'))),{flag:'wx'})
  throw error
} finally {
  cleanup()
  tls?.close()
  attempt('image','rm',tag)
  if(report.passed) rmSync(scratch,{recursive:true,force:true})
  else console.log('Preserved diagnostic directory',scratch)
  writeFileSync(output,JSON.stringify({...report,finished:new Date()},null,2).replaceAll('/run/host_virtiofs'+files,'/data').replaceAll(scratch,'<work>')+'\n')
}
function spawnSyncLogs(id) {
  try {return execFileSync('docker',['logs',id],{encoding:'utf8',stdio:['ignore','pipe','inherit']})}
  catch {return ''}
}
