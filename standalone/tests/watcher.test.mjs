// Replay a real macOS notification order without depending on FSEvents timing.
// Only the delivery of file notifications is simulated. Use the actual files,
// dev compiler, incremental builds, active script set and refresh callback.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {join} from 'node:path'
import {syncBuiltinESMExports} from 'node:module'
import {EventEmitter} from 'node:events'
import {setTimeout as wait} from 'node:timers/promises'
import {development} from '../../packages/blessjs/src/dev.mjs'
import {root} from '../../tests/support.mjs'

test('late rename for the same inode after a direct write does not schedule a second refresh',async()=>{
  const project=fs.mkdtempSync(join(root,'.work/watcher-replay-'))
  const app=join(project,'app'),script=join(app,'page.tsx')
  const source=n=>'export default function Page(){return <h1>Version '+n+'</h1>}'
  const original=fs.watch,handlers=new Map(),builds=[]
  let close
  fs.watch=(path,options,listener)=>{
    const task=new EventEmitter()
    task.deliver=listener??options
    task.close=()=>{if(handlers.get(path)===task)handlers.delete(path)}
    handlers.set(path,task)
    return task
  }
  syncBuiltinESMExports()
  async function built(n){
    const limit=performance.now()+3000
    while(builds.length<n && performance.now()<limit)await wait(10)
    assert.equal(builds.length,n)
  }
  try{
    fs.mkdirSync(app)
    fs.copyFileSync(join(root,'tests/fixture/tsconfig.json'),join(project,'tsconfig.json'))
    fs.writeFileSync(script,source(0))
    const output=join(project,'.bless/dev')
    fs.mkdirSync(output,{recursive:true})
    close=await development(project,output,async manifest=>{builds.push(manifest.id)})
    await built(1)
    const notify=()=>handlers.get(app).deliver('rename','page.tsx')
    const replace=n=>{
      fs.writeFileSync(join(project,'temp'),source(n))
      fs.renameSync(join(project,'temp'),script)
      handlers.get(script).deliver('rename','page.tsx')
      notify()
    }
    const first=handlers.get(script)
    replace(1)
    await built(2)
    const second=handlers.get(script)
    assert(second && first!==second,'Replacement script should have a new direct watcher')
    fs.writeFileSync(script,source(2))
    second.deliver('change','page.tsx')
    second.deliver('rename','page.tsx')
    await built(3)
    notify()
    await wait(120)
    assert.equal(builds.length,3,'The tree event repeated an already compiled version')
    assert.equal(handlers.get(script),second)
    // A genuine inode replacement must still be discovered.
    replace(3)
    await built(4)
    assert.notEqual(handlers.get(script),second)
    fs.writeFileSync(script,source(4))
    handlers.get(script).deliver('change','page.tsx')
    await built(5)
    assert.equal(new Set(builds).size,5)
  }finally{
    fs.watch=original
    syncBuiltinESMExports()
    await close?.()
    fs.rmSync(project,{recursive:true,force:true})
  }
})
