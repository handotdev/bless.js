// Direct upstream Drizzle SQLite imports. No prebundled adapter or linked workspace.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {launch} from '../tests/service.mjs'
import {actions,list,change} from '../examples/reading-list/exercise.mjs'

const file=resolve(process.argv[2])
const cwd=mkdtempSync(join(tmpdir(),'vessel-orm-'))
const digest=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const report={started:new Date(),target:process.platform+'-'+process.arch,sha256:digest(file),renders:[]}
const example=join(import.meta.dirname,'../examples/reading-list')
const release=JSON.parse(execFileSync(file,['--inspect'],{env:{PATH:'/absent'}}))
const license=digest(join(example,'public/drizzle-license.txt'))
async function run(workers,test){
  const s=await launch(file,{cwd,workers})
  try{return await test(s)}
  catch(error){console.error(s.logs());throw error}
  finally{await s.stop()}
}
function inspect(){
  const db=new DatabaseSync(join(cwd,'library.sqlite'),{readOnly:true})
  try{
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    return db.prepare('SELECT id,details,finished,typeof(details) AS storage FROM books ORDER BY id').all().map(row=>{
      assert.equal(row.storage,'blob')
      assert(row.details instanceof Uint8Array)
      const {title}=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(row.details))
      assert.deepEqual(row.details,new TextEncoder().encode(JSON.stringify({title})))
      return {id:row.id,title,finished:!!row.finished}
    })
  }finally{db.close()}
}
try{
  assert.equal(release.target,report.target)
  const packages=report.packages=Object.fromEntries(release.packages.map(p=>[p.name,p.version]))
  assert(!packages['vessel-drizzle-sqlite'])
  for(const [name,{version}] of Object.entries(JSON.parse(readFileSync(join(example,'dependencies.json')))))
    assert.equal(packages[name],version)
  const rows=await run(8,async s=>{
    const {invalid,escaped,reads,rows}=await actions(s,license)
    Object.assign(report,{invalid,escaped,reads})
    if(process.argv.includes('--browser')){
      const {openBrowser}=await import('../../bench/browser.mjs')
      const {interact}=await import('../examples/reading-list/browser.mjs')
      const browser=await openBrowser()
      try{
        report.chrome=browser.version()
        for(const w of [375,1280])report.renders.push(await interact(browser,s,w,cwd))
      }finally{await browser.close()}
    }
    return rows
  })
  assert.deepEqual(inspect(),rows)
  const title="π · 🛶 · 漢字 · O'Brien • 100% _ test"
  const before=await run(1,async s=>{
    assert.deepEqual(await list(s),rows)
    return await change(s,{add:title})
  })
  assert.equal(before.at(-1).title,title)
  assert.deepEqual(inspect(),before)
  const restored=await run(8,async s=>{
    assert.deepEqual(await list(s),before)
    return await change(s,{remove:before.at(-1).id})
  })
  assert.deepEqual(restored,rows)
  assert.deepEqual(inspect(),rows)
  Object.assign(report,{blobs:before.length,restarts:2,passed:true})
}finally{
  report.ended=new Date()
  console.log(JSON.stringify(report))
  rmSync(cwd,{recursive:true,force:true})
}
