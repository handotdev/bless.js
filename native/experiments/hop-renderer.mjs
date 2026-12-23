// This process is only used with the temporary instrumented binary.
import { once } from 'node:events'
import { writeFileSync } from 'node:fs'
import { startRuntime } from '../../packages/blessjs/src/runtime.mjs'
import { readBuild } from '../../packages/blessjs/src/manifest.mjs'

const [directory,socket,trace]=process.argv.slice(2)
const runtime=startRuntime({directory,manifest:readBuild(directory),engine:'blood'})
const rows=[]
runtime.server.prependListener('request',(req,res)=>{
  const enter=process.hrtime.bigint()
  const sent=req.headers['x-bless-sent-us']
  req.headers['x-bless-sent-us']=sent.slice(0,-3)
  const end=res.end
  res.end=function(...args) {
    const handoff=process.hrtime.bigint()
    const result=end.apply(this,args)
    rows.push([sent,String(enter),String(handoff)])
    return result
  }
})
let stopping=false
async function stop() {
  if (stopping) return
  stopping=true
  await runtime.close()
  writeFileSync(trace,JSON.stringify(rows))
  process.exit(0)
}
process.on('SIGTERM',stop)
process.on('disconnect',stop)
runtime.server.listen(socket)
await once(runtime.server,'listening')
process.send('ready')
