import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'

export async function launch(file,{cwd,env={},args=['--port','0'],workers}={}) {
  const child=spawn(resolve(file),[...args,...(workers?['--workers',String(workers)]:[])],{
    cwd,env:{LANG:'en_US.UTF-8',PATH:'/absent',...env},stdio:['ignore','pipe','pipe']
  })
  const closed=once(child,'close')
  const start=performance.now()
  let output='',status
  child.on('exit',(code,signal)=>{status={code,signal}})
  const record=bytes=>{output=(output+bytes).slice(-32000)}
  child.stdout.on('data',record)
  child.stderr.on('data',record)
  const stop=async(signal='SIGTERM')=>{
    if (!status) child.kill(signal)
    const timer=setTimeout(()=>child.kill('SIGKILL'),6000).unref()
    try {
      const [code,sig]=await closed
      assert.equal(sig,null,output)
      assert.equal(code,0,output)
    } finally {clearTimeout(timer)}
  }
  while (!/^READY \d+\r?$/m.test(output)) {
    if (status || performance.now()-start>10000) {
      if (!status) child.kill('SIGKILL')
      throw Error('Server failed to start '+output)
    }
    await wait(3)
  }
  const port=Number(output.match(/^READY (\d+)/m)[1])
  assert(port>0 && port<=65535)
  const url='http://127.0.0.1:'+port
  return {child,pid:child.pid,url,port,stop,logs:()=>output,closed,
    get:(path,init={})=>fetch(url+path,{signal:AbortSignal.timeout(14500),redirect:'manual',...init})}
}
