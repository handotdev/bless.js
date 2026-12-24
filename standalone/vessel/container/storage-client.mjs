// Runs in an external verifier. The HTTP client has no database mount.
// The SQLite reader has no network and runs only after the app stops.
import assert from 'node:assert/strict'
import {copyFileSync,readdirSync,lstatSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'

const {app,database,before,changes,after,mode,jar}=plan
const shop=app==='record-shop'
const titles={'blue-hour':'Blue Hour','melt-index':'Melt Index','after-rain':'After Rain','soft-focus':'Soft Focus'}
assert.equal(process.getuid(),65532)
assert.equal(process.version,'v22.18.0')

function inspect(){
  const dir='/data',stat=lstatSync(dir)
  const owner=[stat.uid,stat.gid,stat.mode&0o777]
  assert.deepEqual(owner,[65532,65532,0o700])
  const entries=[]
  for(const name of readdirSync(dir).sort()){
    const info=lstatSync(dir+'/'+name)
    assert(info.isFile()&&info.uid===65532&&info.gid===65532)
    assert(['','-wal','-shm','-journal'].some(s=>database+s===name))
    entries.push({name,bytes:info.size})
    // Reconstruct the SQLite snapshot on a private tmpfs. Rebuild the
    // WAL index from the log, never change the original volume.
    if(!name.endsWith('-shm'))copyFileSync(dir+'/'+name,'/tmp/'+name)
  }
  assert(entries.some(e=>e.name===database&&e.bytes>0))
  const db=new DatabaseSync('/tmp/'+database)
  try{
    const integrity=db.prepare('PRAGMA integrity_check').get().integrity_check
    const foreign=db.prepare('PRAGMA foreign_key_check').all().length
    assert.equal(integrity,'ok')
    assert.equal(foreign,0)
    const journal=db.prepare('PRAGMA journal_mode').get().journal_mode
    let rows
    if(shop){
      assert.equal(journal,'wal')
      const sessions=db.prepare('SELECT id FROM sessions ORDER BY rowid').all()
      const picks=db.prepare('SELECT slug FROM picks WHERE session=? ORDER BY rowid DESC')
      rows=sessions.map(row=>picks.all(row.id).map(x=>x.slug))
    }else{
      const books=db.prepare('SELECT id, details, finished FROM books ORDER BY id').all()
      rows=books.map(b=>{
        assert(b.details instanceof Uint8Array)
        assert([0,1].includes(b.finished))
        return {id:b.id,title:JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(b.details)).title,finished:!!b.finished}
      })
    }
    assert.deepEqual(rows,after)
    return {entries,owner,integrity,foreign,journal,rows}
  }finally{db.close()}
}

async function visit(){
  const origin='http://127.0.0.1:8080'
  const api=shop?'/api/records':'/api/books'
  const page=shop?'/saved':'/'
  const count={writes:0,gets:0,pages:0}
  async function request(index,path,data){
    const headers={}
    if(jar[index])headers.cookie=jar[index]
    if(data)Object.assign(headers,{origin,'Content-Type':'application/json'})
    const response=await fetch(origin+path,{method:data?'POST':'GET',headers,
      body:data&&JSON.stringify(data),redirect:'error',signal:AbortSignal.timeout(8000)})
    assert.equal(response.status,200)
    assert.equal(response.headers.get('x-bless-engine'),'standalone')
    assert.match(response.headers.get('cache-control')??'',/\bno-store\b/)
    if(shop)assert.match(response.headers.get('cache-control'),/\bprivate\b/)
    const cookie=response.headers.get('set-cookie')
    if(cookie){
      assert(shop&&data&&index<2&&!jar[index])
      assert(/;\s*HttpOnly\b/i.test(cookie))
      const token=cookie.split(';')[0]
      assert(/^runout=[0-9a-f]{48}$/.test(token)&&!jar.includes(token))
      jar[index]=token
    }
    if(data)count.writes++
    else if(path===api)count.gets++
    else count.pages++
    return path===api?response.json():response.text()
  }
  async function check(state){
    for(const i of shop?[0,1,2]:[0]){
      const list=shop?state[i]??[]:state
      const actual=await request(i,api)
      assert.deepEqual(actual,shop?{picks:list}:list)
      const html=await request(i,page)
      const {data}=JSON.parse(html.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1])
      assert.deepEqual(shop?data.initial:data,list)
      const content=html.match(/<main\b[^]*?<\/main>/)[0]
      if(shop){
        for(const [slug,title] of Object.entries(titles))assert.equal(content.includes(title),list.includes(slug))
      }else for(const book of list)assert(content.includes(book.title))
    }
  }
  await check(before)
  for(const [index,body] of changes){
    const result=await request(index,api,body)
    const list=shop?after[index]:after
    if(shop)assert.deepEqual(result,{picks:list})
    else if(body.add)assert(result.some(book=>book.title===body.add&&!book.finished))
    else if(body.remove)assert(!result.some(book=>book.id===body.remove))
    else assert.equal(result.find(book=>book.id===body.id).finished,body.finished)
  }
  await check(after)
  assert.equal(jar.length,shop?2:0)
  return {jar,count}
}

assert(['http','inspect'].includes(mode))
console.log(JSON.stringify(mode==='http'?await visit():inspect()))
