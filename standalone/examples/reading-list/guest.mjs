// The verifier runs in the offline developer image. The app is a
// renamed executable launched without PATH or node_modules.
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {launch} from './service.mjs'
import {actions,list} from './exercise.mjs'

const [file,sha,license]=process.argv.slice(2)
assert.equal(process.getuid(),65532)
assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),sha)
let flow,restored
const serve=()=>launch(file,{cwd:'/tmp'})
const first=await serve()
try{flow=await actions(first,license)}
catch(error){console.error(first.logs());throw error}
finally{await first.stop()}
const again=await serve()
try{restored=await list(again)}finally{await again.stop()}
assert.deepEqual(restored,flow.rows)
const fileList=readdirSync('/tmp').filter(name=>name!=='node-compile-cache')
assert.deepEqual(fileList,['books.sqlite'])
const db=new DatabaseSync('/tmp/books.sqlite',{readOnly:true})
try{
  const rows=db.prepare('SELECT id,title,finished FROM books ORDER BY id').all()
  assert.deepEqual(rows.map(b=>({...b,finished:!!b.finished})),restored)
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
}finally{db.close()}
console.log(JSON.stringify({target:process.platform+'-'+process.arch,node:process.version,sha,flow,restored,fileList,integrity:'ok'}))
