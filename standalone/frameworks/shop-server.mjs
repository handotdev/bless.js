// The standalone executable receives an empty PATH. For both adapters use
// the same pinned Node build as the third-party framework comparison.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {join} from 'node:path'
import {createServer} from 'node:net'
import {node,environment} from './setup.mjs'
import {readyPort} from '../bench/processes.mjs'
import {cli} from './vessel.mjs'
import {protocol} from './server.mjs'
import {identify} from './trials.mjs'

const host='127.0.0.1'
export const program=(id,port)=>{
  const args=['--host',host,'--port',String(port)]
  if(id==='node'||id==='blood')return ['node',cli,'start','--engine',id,...args]
  assert(['vessel','two','four','eight'].includes(id))
  const workers={two:2,four:4,eight:8}[id]
  return ['./record-shop',...args,...workers?['--workers',String(workers)]:[]]
}
const inFlight=new Set()
function stop(child,signal){
  if(!child.pid)return
  try{process.kill(-child.pid,signal)}
  catch(e){if(e.code!=='ESRCH')throw e}
}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{
  for(const c of inFlight)stop(c,'SIGTERM')
  setTimeout(()=>{for(const c of inFlight)stop(c,'SIGKILL');process.exit(1)},6000)
})
async function allocate(){
  const s=createServer()
  s.listen(0,host)
  await once(s,'listening')
  const {port}=s.address()
  await new Promise(resolve=>s.close(resolve))
  return port
}
export async function shopServer({app,service,home,meter,database},id,callback){
  const engine=protocol(id),native=engine==='standalone'
  const port=await allocate()
  const argv=program(id,port)
  const command=native?join(service,'record-shop'):node
  const env={...native?{HOME:home,PATH:'',LANG:'en_US.UTF-8'}:environment(home),
    NODE_ENV:'production',VESSEL_SHOP_DB:database,BLESS_TEST:'1'}
  const start=performance.now()
  const child=spawn(command,argv.slice(1),{env,cwd:native?service:app,detached:true,stdio:['ignore','pipe','pipe']})
  inFlight.add(child)
  let log='',status,ready,fail
  const started=new Promise((resolve,reject)=>{ready=resolve;fail=reject})
  const append=buf=>{
    log=(log+buf).slice(-4200)
    const result=readyPort(engine,log.replace(/\u001b\[[\d;]*m/g,''))
    if(result)ready(result)
  }
  child.stdout.on('data',append)
  child.stderr.on('data',append)
  const closed=new Promise(resolve=>{
    child.once('error',fail)
    child.once('close',(code,signal)=>{
      inFlight.delete(child)
      status={code,signal}
      fail(Error('Early exit '+JSON.stringify(status)))
      resolve(status)
    })
  })
  const watchdog=setTimeout(()=>fail(Error('Startup timed out')),45000)
  let problem,result
  try{
    assert.equal(await started,port)
    clearTimeout(watchdog)
    const info={engine,id,port,pid:child.pid,argv,readyMs:performance.now()-start,url:'http://'+host+':'+port}
    const roles=identify(info,meter)
    result=await callback({...info,roles})
    if(status)throw Error('Exit during trial')
  }catch(e){problem=Error(id+' '+e.message+'\n'+log,{cause:e})}
  finally{
    clearTimeout(watchdog)
    if(!status)child.kill('SIGTERM')
    const timeout=setTimeout(()=>stop(child,'SIGKILL'),12500)
    const end=await closed
    clearTimeout(timeout)
    if(!problem&&(end.signal==='SIGKILL'||(end.code&&end.code!==143)))problem=Error('Unclean shutdown '+id+': '+log)
  }
  if(problem)throw problem
  return result
}
