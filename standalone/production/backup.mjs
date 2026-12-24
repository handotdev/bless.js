// A recovery drill on a throwaway database. The standalone server keeps
// serving as a separate operator connection pins a point in the WAL.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {constants,copyFileSync,mkdirSync,mkdtempSync,readFileSync,rmSync,statSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {backup,DatabaseSync} from 'node:sqlite'
import {launch} from '../tests/service.mjs'

const binary=resolve(process.argv[2])
const digest=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const report={target:process.platform+'-'+process.arch,sha256:digest(binary),started:new Date(),
  node:process.version,sqlite:process.versions.sqlite,sources:{},reads:0,writes:0,copies:[]}
for(const f of ['production/backup.mjs','tests/service.mjs'])
  report.sources['standalone/'+f]=digest(join(import.meta.dirname,'..',f))
const records=['blue-hour','melt-index','after-rain','soft-focus','here-again','kite-season','basin-street','paper-moon']
const users=Array.from({length:32},(_,i)=>[records[(i+1+Math.floor(i/8))%8],records[i%8]])
assert.equal(new Set(users.map(list=>list.join('/'))).size,users.length)
const cookies=[]
const tmp=mkdtempSync(join(tmpdir(),'vessel-backup-'))
const source=join(tmp,'live.sqlite')
const start=(path,workers)=>launch(binary,{cwd:tmp,workers,env:{VESSEL_SHOP_DB:path,VESSEL_ORIGIN:'https://shop.invalid'}})
async function request(server,i,expected,slug,saved=true){
  const headers={}
  if(cookies[i])headers.cookie=cookies[i]
  if(slug)headers['content-type']='application/json'
  const r=await server.get('/api/records',{headers,...(slug?{method:'POST',body:JSON.stringify({slug,saved})}:{})})
  assert.equal(r.status,200)
  assert.match(r.headers.get('cache-control'),/no-store/)
  const field=r.headers.get('set-cookie')
  if(slug&&!cookies[i]){
    assert(/^runout=[0-9a-f]{48}; HttpOnly; Path=\/; SameSite=Lax; Max-Age=2592000; Secure$/.test(field))
    const value=field.split(';')[0]
    assert(!cookies.includes(value))
    cookies[i]=value
  }else assert(field===null)
  assert.deepEqual((await r.json()).picks,expected)
  if(slug)report.writes++
  else report.reads++
}
async function readLists(server,lists){
  await Promise.all(cookies.map((_,i)=>request(server,i,lists[i]??[])))
  await request(server,-1,[])
}

function check(db,lists){
  assert.equal(db.prepare('PRAGMA user_version').get().user_version,1)
  assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[])
  const counts=db.prepare('SELECT (SELECT COUNT(*) FROM sessions) n, (SELECT COUNT(*) FROM picks) p').get()
  assert.deepEqual([counts.n,counts.p],[lists.length,lists.flat().length])
  return {sessions:counts.n,picks:counts.p}
}
async function capture(db,name,lists){
  const path=join(tmp,name+'.sqlite')
  const counts=check(db,lists)
  const pages=await backup(db,path,{rate:1})
  assert(pages>1)
  const bytes=statSync(path).size
  assert.equal(bytes,pages*db.prepare('PRAGMA page_size').get().page_size)
  report.copies.push({name,...counts,pages,bytes})
  return path
}

// Only the completed backup file moves to the new directory. Never share
// WAL files or open the backup itself for serving.
async function restore(snapshot,lists,workers){
  const dir=join(tmp,'restored-'+workers)
  mkdirSync(dir,{mode:0o700})
  const path=join(dir,'shop.sqlite')
  const before=digest(snapshot)
  copyFileSync(snapshot,path,constants.COPYFILE_EXCL)
  assert.equal(digest(path),before)
  const db=new DatabaseSync(path,{readOnly:true})
  try{check(db,lists)}finally{db.close()}
  const s=await start(path,workers)
  const updated=lists.map(list=>['orbital',...list])
  try{
    await readLists(s,lists)
    await Promise.all(updated.map((picks,i)=>request(s,i,picks,'orbital')))
  }finally{await s.stop()}
  const restarted=await start(path,workers===1?8:1)
  try{await readLists(restarted,updated)}finally{await restarted.stop()}
  const reopened=new DatabaseSync(path,{readOnly:true})
  try{check(reopened,updated)}finally{reopened.close()}
  assert.equal(digest(snapshot),before)
}

try{
  const live=await start(source,8)
  try{
    await Promise.all(users.map(async([second,first],i)=>{
      await request(live,i,[first],first)
      await request(live,i,[second,first],second)
    }))
    const reader=new DatabaseSync(source,{readOnly:true})
    let early,late
    const changed=[...users.map(([second])=>[second]),...records.map(slug=>[slug])]
    try{
      assert.equal(reader.prepare('PRAGMA journal_mode').get().journal_mode,'wal')
      reader.exec('BEGIN')
      check(reader,users) // Establish the snapshot before the next 40 writes.
      await Promise.all(changed.map((picks,i)=>i<users.length
        ?request(live,i,picks,users[i][1],false)
        :request(live,i,picks,picks[0])))
      await readLists(live,changed)
      assert.equal(new Set(cookies).size,changed.length)
      assert(statSync(source+'-wal').size>32)
      early=await capture(reader,'before',users)
      reader.exec('ROLLBACK')
      late=await capture(reader,'after',changed)
    }finally{reader.close()}
    await restore(early,users,1)
    await restore(late,changed,8)
    await readLists(live,changed)
  }finally{await live.stop()}
  report.passed=true
  report.ended=new Date()
  console.log(JSON.stringify(report,null,2))
}finally{rmSync(tmp,{recursive:true,force:true})}
