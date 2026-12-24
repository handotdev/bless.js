// Supplemental macOS isolation proof. The sandbox is a test constraint,
// never an application dependency. Run on a disposable empty app database.
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {chmodSync,copyFileSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,realpathSync,rmSync,writeFileSync} from 'node:fs'
import {basename,join,resolve} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {parseArgs} from 'node:util'
import {launch} from '../tests/service.mjs'
import {prepareMeter,sha,snapshot} from '../../bench/system.mjs'
import {shopClients} from '../bench/shop-traffic.mjs'

const {values:{binary,out,quick,workers}}=parseArgs({options:{
  binary:{type:'string'},out:{type:'string'},workers:{type:'string',default:'1'},quick:{type:'boolean'}
}})
assert.equal(process.platform,'darwin')
assert(!existsSync(out))
const ctx=import.meta.dirname,sandbox='/usr/bin/sandbox-exec',profile=join(ctx,'mac.sb')
const dir=realpathSync(mkdtempSync('/private/tmp/bless-sandbox-'))
const app=join(dir,'Read only'),data=join(dir,'data'),cwd=join(dir,'empty')
const database=join(data,'catalog.sqlite'),control=join(dir,'control'),meter=join(dir,'meter')
const launcher=file=>['-D','APP='+file,'-D','DATA='+data,'-f',profile,file]
const exec=(cmd,...args)=>execFileSync(cmd,args,{encoding:'utf8',timeout:20000}).trim()
const report={started:new Date(),passed:false,target:process.platform+'-'+process.arch,
  os:exec('sw_vers','-productVersion'),workers:+workers,sha256:sha(binary),
  profile:sha(profile),control:sha(join(ctx,'controls.c')),driver:sha(import.meta.filename),runs:[]}
mkdirSync(resolve(out,'..'),{recursive:true})
function record(s,file,phase) {
  const live=snapshot(s.pid,meter)
  assert.equal(live.processes.length,1)
  assert.equal(live.processes[0][0],s.pid)
  assert.equal(Number(exec('lsof','-nP','-tiTCP:'+s.port,'-sTCP:LISTEN')),s.pid)
  const raw=exec('lsof','-nP','-a','-p',String(s.pid),'-Fftn')
  const entries=[]
  let item
  for(const line of raw.split('\n')) {
    if(line.startsWith('f'))entries.push(item={fd:line.slice(1)})
    if(line.startsWith('t'))item.type=line.slice(1)
    if(line.startsWith('n'))item.name=line.slice(1)
  }
  const paths=[...new Set(entries.filter(e=>e.name?.startsWith('/')&&e.type==='REG').map(e=>e.name))]
  const tcp=entries.filter(e=>/^IPv/.test(e.type)).map(e=>e.name)
  assert(paths.includes(file),'Expected the running app in the list of loaded files')
  assert.deepEqual(entries.filter(e=>e.fd==='cwd').map(e=>e.name),[cwd])
  for(const path of paths)assert(path===file || path.startsWith(data+'/') ||
    /^\/(usr\/lib\/|System\/|private\/var\/db\/timezone\/)/.test(path),'Unexpected mapped file '+path.replaceAll(dir,'<temp>'))
  assert(paths.every(p=>!/node_modules|libnode|javascriptcore|\/bun\/|libv8/i.test(p)))
  assert(tcp.length>0 && tcp.every(t=>/^127\.0\.0\.1:\d+(->127\.0\.0\.1:\d+)?$/.test(t)),JSON.stringify(tcp))
  return {phase,live,paths:paths.map(p=>p.replaceAll(dir,'<temp>')),tcp}
}
let s
try {
  for(const path of [app,cwd,data])mkdirSync(path)
  prepareMeter(meter)
  exec('clang','-O2','-Wall','-Werror',join(ctx,'controls.c'),'-o',control)
  const denied=join(dir,'denied'),yes=join(data,'allowed')
  writeFileSync(denied,'external test data')
  writeFileSync(yes,'authorized test data')
  report.controls=exec(sandbox,...launcher(control),yes,denied,join(dir,'must-not-exist'))
  assert.match(report.controls,/fork and spawn denied/)
  assert(!existsSync(join(dir,'must-not-exist')))
  rmSync(yes)
  assert.deepEqual(readdirSync(data),[])
  const users=[]
  for(const name of ['records Ω','second-name']) {
    const first=users.length===0
    const exe=join(app,name)
    copyFileSync(binary,exe)
    chmodSync(exe,0o555)
    chmodSync(app,0o555)
    assert.equal(sha(exe),report.sha256)
    exec('/usr/bin/codesign','--verify','--strict',exe)
    const linked=exec('otool','-L',exe).split('\n').slice(1).map(x=>x.trim().split(' (')[0])
    assert(linked.every(p=>/^\/(usr\/lib\/lib(System\.B|z\.1)\.dylib|System\/Library\/Frameworks\/(CoreFoundation|SystemConfiguration)\.framework\/Versions\/A\/(CoreFoundation|SystemConfiguration))$/.test(p)))
    s=await launch(sandbox,{args:[...launcher(exe),'--port','0','--host','127.0.0.1'],cwd,workers:+workers,
      env:{BLESS_SHOP_DB:database,BLESS_TEST:'1',HOME:cwd,TMPDIR:cwd}})
    const result={name,linked,port:s.port,pid:s.pid,observations:[]}
    report.runs.push(result)
    result.observations.push(record(s,exe,'startup'))
    if(first && !quick) {
      const path=out.replace(/\.json$/,'.browser.json')
      const browser=spawn(process.execPath,[join(ctx,'../tests/shop.mjs'),'--origin='+s.url,'--out='+path],{stdio:'inherit'})
      assert.equal((await once(browser,'close'))[0],0)
      assert.equal(JSON.parse(readFileSync(path)).passed,true)
      report.chrome=basename(path)
    }
    const group=shopClients(s.port,'standalone',4)
    try {
      if(first) {
        await group.init()
        users.push(...group.users)
      } else group.users.push(...users)
      await group.verify()
      const slow=s.get('/slow').then(r=>r.text())
      await wait(50)
      const work=Promise.all(group.users.map(async(_,i)=>{
        for(let k=0;k<100;k++)await group.step(i,performance.now())
      }))
      result.observations.push(record(s,exe,'serving'))
      await work
      await group.verify()
      assert.match(await slow,/Slow pressing/)
      result.observations.push(record(s,exe,'after'))
      result.requestsChecked=400
    } finally {group.close()}
    await s.stop()
    s=null
    result.gracefulExit=true
    assert.equal(sha(exe),report.sha256)
    assert.deepEqual(readdirSync(app),[name])
    assert.deepEqual(readdirSync(cwd),[])
    result.data=readdirSync(data).sort()
    assert(result.data.includes('catalog.sqlite') && result.data.every(p=>/^catalog\.sqlite(?:-wal|-shm)?$/.test(p)))
    chmodSync(app,0o755)
    rmSync(exe)
  }
  report.passed=true
  console.log('Two sandboxed starts, four sessions recovered, 800 checked requests')
} catch(error) {
  report.message=error.message.replaceAll(dir,'<temp>').slice(0,350)
  if(s)console.error(s.logs().slice(-450))
  throw error
} finally {
  if(s)await s.stop()
  report.ended=new Date()
  writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  if(existsSync(app))chmodSync(app,0o755)
  rmSync(dir,{recursive:true,force:true})
}
