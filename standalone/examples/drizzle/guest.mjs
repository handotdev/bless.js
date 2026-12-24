// The driver and independent SQLite reader use Node. The relocated
// application is launched without PATH and has only a writable /tmp.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import {launch} from './service.mjs'
import {actions,list,change} from './exercise.mjs'

const [app,expected,license]=process.argv.slice(2)
const sha=createHash('sha256').update(readFileSync(app)).digest('hex')
assert.equal(sha,expected)
if(process.platform==='linux')assert.equal(process.getuid(),65532)
const open=()=>launch(app,{cwd:process.cwd()})
async function run(use){
  const server=await open()
  try{return await use(server)}
  catch(e){console.error(server.logs());throw e}
  finally{await server.stop()}
}
const title="π · 🛶 · 漢字 · O'Brien • 100% _ test"
const flow=await run(async s=>{
  const result=await actions(s,license)
  const extra=await change(s,{add:title})
  assert.equal(extra.length,result.rows.length+1)
  assert.equal(extra.at(-1).title,title)
  return result
})
const readOnly=()=>{
  const db=new DatabaseSync('library.sqlite',{readOnly:true})
  try{
    const rows=db.prepare('SELECT id, details, finished, typeof(details) AS storage FROM books ORDER BY id').all()
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    return rows.map(row=>{
      assert.equal(row.storage,'blob')
      assert(row.details instanceof Uint8Array)
      const {title}=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(row.details))
      assert.deepEqual(new Uint8Array(row.details),new TextEncoder().encode(JSON.stringify({title})))
      return {id:row.id,title,finished:!!row.finished}
    })
  }finally{db.close()}
}
const before=readOnly()
assert.equal(before.at(-1).title,title)
const restored=await run(async s=>{
  assert.deepEqual(await list(s),before)
  return change(s,{remove:before.at(-1).id})
})
assert.deepEqual(restored,flow.rows)
assert.deepEqual(readOnly(),flow.rows)
assert.deepEqual(await run(list),restored)
const fileList=readdirSync('.').filter(f=>f!=='node-compile-cache')
assert.deepEqual(fileList,['library.sqlite'])
console.log(JSON.stringify({target:process.platform+'-'+process.arch,sha,flow,restored,
  blobs:before.length,unicodeRestored:true,restarts:2,integrity:'ok',fileList}))
