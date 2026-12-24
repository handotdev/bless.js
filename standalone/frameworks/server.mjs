// Production commands in private app folders. Use a fresh port for each
// process. Probe readiness with TCP only. The browser sends the first GET.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {connect,createServer} from 'node:net'
import {basename,join,relative,resolve} from 'node:path'
import {mkdirSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {node,json,environment} from './setup.mjs'

const address='127.0.0.1'
export const origin=port=>'http://'+address+':'+port
const groups=new Set()
async function freePort(){
  const s=createServer()
  s.listen(0,address)
  await once(s,'listening')
  const {port}=s.address()
  await new Promise(resolve=>s.close(resolve))
  return port
}
function signalled(child,signal){
  if(!child.pid)return
  try{process.kill(-child.pid,signal)}
  catch(e){if(e.code!=='ESRCH')throw e}
}
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{
  for(const child of groups)signalled(child,'SIGTERM')
  setTimeout(()=>{for(const child of groups)signalled(child,'SIGKILL');process.exit(1)},3500)
})
function accepting(port){
  return new Promise(resolve=>{
    const s=connect({host:address,port})
    const finish=ok=>{s.destroy();resolve(ok)}
    s.once('connect',()=>finish(true))
    s.once('error',()=>finish(false))
    s.setTimeout(100,()=>finish(false))
  })
}
// The original HTTP and browser verifier uses "next" as its third-party
// response policy. This skips only the two private Vessel response headers.
// The command, PID, framework and trial index remain distinct in all records.
export function protocol(id){
  return ['router','router-node','start','next'].includes(id)?'next':
    ['node','blood'].includes(id)?id:'standalone'
}
function program({id,dir,exe,workers,cli},port){
  const args=['--host',address,'--port',String(port)]
  if(id==='next')return [node,'node_modules/next/dist/bin/next','start','--hostname',address,'--port',String(port)]
  if(id==='router-node')return [node,'router-node.mjs']
  if(id==='router'){
    const base='node_modules/@react-router/serve'
    const {bin}=json(join(dir,base,'package.json'))
    const script=typeof bin==='string'?bin:bin['react-router-serve']
    assert(script&&!script.includes('..'))
    return [node,join(base,script),'build/server/index.js']
  }
  if(id==='start')return [node,'.output/server/index.mjs']
  if(id==='node'||id==='blood')return [node,cli,'start','--engine',id,...args]
  return [resolve(exe),...args,...workers?['--workers',String(workers)]:[]]
}
export async function runServer(app,fn){
  const port=await freePort()
  const {dir,id,home,exe}=app
  const [programPath,...args]=program(app,port)
  const argv=[programPath===node?'node':'./'+basename(exe),...args.map(p=>p.startsWith('/')?relative(dir,p):p)]
  mkdirSync(home,{recursive:true})
  const env=programPath===node?{
    ...environment(home),NODE_ENV:'production',HOST:address,PORT:String(port),NITRO_HOST:address,
    NITRO_PORT:String(port),npm_config_offline:'true'}:{PATH:'',HOME:home,LANG:'en_US.UTF-8',NODE_ENV:'production'}
  const start=performance.now()
  const child=spawn(programPath,args,{cwd:dir,env,detached:true,stdio:['ignore','pipe','pipe']})
  groups.add(child)
  let log='',loggedBytes=0
  function record(chunk){
    loggedBytes+=chunk.length
    log=(log+chunk).slice(-3500)
  }
  child.stdout.on('data',record)
  child.stderr.on('data',record)
  let ended
  const closed=new Promise(resolve=>{
    child.once('close',(code,signal)=>{ended={code,signal};resolve(ended)})
    child.once('error',e=>record(String(e)))
  })
  let value,failure
  try{
    while(!await accepting(port)){
      if(ended)throw Error('Process exited before readiness')
      if(performance.now()-start>60000)throw Error('No listening server within a minute')
      await delay(2)
    }
    const readyMs=performance.now()-start
    const s={id,engine:protocol(id),port,url:origin(port),start,readyMs,pid:child.pid,argv,logged:()=>loggedBytes}
    value=await fn(s)
    if(ended)throw Error('Process stopped during a trial')
  }catch(e){
    failure=Error(id+' · '+e.message+'\n'+log,{cause:e})
  }finally{
    if(!ended)child.kill('SIGTERM')
    const timeout=setTimeout(()=>signalled(child,'SIGKILL'),13000)
    const end=await closed
    clearTimeout(timeout)
    groups.delete(child)
    if(!failure&&(end.signal==='SIGKILL'||(end.code&&end.code!==143)))failure=Error(id+' unclean shutdown '+JSON.stringify(end)+'\n'+log)
  }
  if(failure)throw failure
  return value
}
