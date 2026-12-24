// Controlled drain test, run directly on macOS and inside a disposable
// test container on Linux. Only the child created here receives signals.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,readdirSync,readlinkSync} from 'node:fs'
import {once} from 'node:events'
import {connect} from 'node:net'
import {setTimeout as wait} from 'node:timers/promises'
import {launch} from './service.mjs'
const [file,mode='pending',count='3']=process.argv.slice(2)
const ms=()=>Math.round(performance.now()*100)/100
const report={target:process.platform+'-'+process.arch,mode,node:process.version,
  sha256:createHash('sha256').update(readFileSync(file)).digest('hex'),trials:[]}
const sockets=pid=>{
  if(process.platform!=='linux')return null
  const dir='/proc/'+pid+'/fd/'
  return readdirSync(dir).filter(k=>{try{return readlinkSync(dir+k).startsWith('socket:')}catch{return false}}).length
}
const rounds={
  pending:[['ready',1],['ready',8]],
  smoke:[['normal',8],['ready',8],['pending',8],['idle',8]],
  normal:[['normal',8]],
  all:[['ready',1],['ready',8],['pending',1],['pending',8],['normal',8],['idle',8]]
}
assert(rounds[mode]&&+count>0&&+count<=50)
async function trial(type,workers,round){
  const started=ms(),conns=[]
  const server=await launch(file,{workers})
  const {child,pid,port}=server
  let stopped=false
  const info={type,workers,round,startup:ms()-started}
  try{
    const pause=async()=>{
      assert(child.kill('SIGSTOP'))
      stopped=true
      await wait(220)
    }
    const total=12
    const t=ms()
    info.before=sockets(pid)
    if(type==='pending')await pause()
    const responses=await Promise.all(Array.from({length:total},async(_,i)=>{
      const c=connect({port,host:'127.0.0.1'})
      c.setNoDelay(true)
      conns.push(c)
      let response='',code='',first
      c.on('error',e=>{code=e.code})
      c.on('data',bytes=>{first??=ms()-t;response+=bytes})
      const result=new Promise(resolve=>c.once('close',()=>{
        const body=response.split('\r\n\r\n')[1]||''
        const id=body.match(/"id":"([\da-f-]{36})"/i)?.[1]
        const ok=!!id&&response.startsWith('HTTP/1.1 200')
        resolve({i,ok,code,first,done:ms()-t,bytes:response.length,id})
      }))
      await once(c,'connect')
      return {c,result}
    }))
    if(type==='ready'||type==='idle'){
      await wait(180)
      info.accepted=sockets(pid)
      if(info.accepted!==null)assert(info.accepted>=info.before+total,'Server did not accept all test sockets')
      if(type==='ready')await pause()
    }
    if(type!=='idle'){
      const bytes='GET /health?wait=500 HTTP/1.1\r\nHost: 127.0.0.1:'+port+'\r\nConnection: close\r\n\r\n'
      await Promise.all(conns.map(c=>new Promise(resolve=>c.write(bytes,resolve))))
      info.written=ms()-t
      await wait(type==='normal'?180:35)
    }
    info.term=ms()-t
    assert(child.kill('SIGTERM'))
    if(stopped){assert(child.kill('SIGCONT'));stopped=false}
    const watchdog=setTimeout(()=>child.kill('SIGKILL'),7000)
    try{
      const [code,signal]=await server.closed
      info.exit={code,signal}
      info.elapsed=ms()-t
      info.responses=await Promise.all(responses.map(s=>s.result))
      info.completed=info.responses.filter(r=>r.ok).length
      info.duration=info.elapsed-info.term
      info.passed=info.exit.code===0&&info.exit.signal===null&&
        (type==='idle'?info.completed===0&&info.responses.every(x=>x.bytes===0)&&info.duration<1800:
          info.completed===total&&new Set(info.responses.map(r=>r.id)).size===total)
    }finally{clearTimeout(watchdog)}
    process.stderr.write([round,type,workers,info.completed,Math.round(info.duration)+'ms'].join(' ')+'\n')
    report.trials.push(info)
  }finally{
    if(stopped)child.kill('SIGCONT')
    if(child.exitCode==null&&child.signalCode==null)await server.stop()
    for(const c of conns)c.destroy()
  }
}
try{
  for(let i=0;i<+count;i++)for(const [kind,n] of rounds[mode])await trial(kind,n,i)
  report.passed=report.trials.every(t=>t.passed)
}finally{process.stdout.write(JSON.stringify(report))}
