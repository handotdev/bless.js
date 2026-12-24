// Test client only. Runs next to a renamed executable to inspect the
// saved data independently, after the last runtime connection has closed.
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,readdirSync,existsSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {launch} from './service.mjs'

const [file,rounds,workers,count,restart]=process.argv.slice(2)
const slugs=['blue-hour','melt-index','soft-focus','after-rain']
const time=()=>new Date().toISOString()
const tmp=mkdtempSync(join(tmpdir(),'fresh-migration-'))
const sha256=createHash('sha256').update(readFileSync(file)).digest('hex')
const result={started:time(),node:process.version,target:process.platform+'-'+process.arch,sha256,trials:[]}
const now=()=>Math.round(performance.now()*10)/10
const db=join(tmp,'store','catalog.sqlite')
let logs=[]
async function test(i){
  const started=now()
  const trial={index:i,posts:0,reads:0,sessions:0,restored:0,failures:[],probes:[]}
  const begin=()=>launch(file,{cwd:tmp,workers:+workers,env:{VESSEL_SHOP_DB:db}})
  const end=async(s)=>{
    await s.stop(i%2?'SIGINT':'SIGTERM')
    const lines=s.logs().trim().split(/\r?\n/).filter(x=>x.startsWith('sql-probe '))
    trial.probes.push(...lines)
    if(s.logs().includes('failed'))logs.push(s.logs().replace(/^READY \d+\n?/,'').trim())
  }
  const read=async(s,users)=>{
    const set=await Promise.all(users.map(async({cookie,slug})=>{
      const r=await s.get('/api/records',{headers:{cookie}})
      if(r.status!==200){trial.failures.push(['read',r.status]);await r.text();return 0}
      assert.deepEqual((await r.json()).picks,[slug])
      return 1
    }))
    return set.reduce((x,y)=>x+y,0)
  }
  const s=await begin()
  trial.ready=now()-started
  let users
  try{
    users=(await Promise.all(Array.from({length:+count},async(_,n)=>{
      const slug=slugs[n%slugs.length]
      const r=await s.get('/api/records',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,saved:true})})
      if(r.status!==200){trial.failures.push(['post',r.status]);await r.text();return null}
      assert.deepEqual((await r.json()).picks,[slug])
      return {cookie:r.headers.get('set-cookie').split(';')[0],slug}
    }))).filter(Boolean)
    trial.posts=users.length
    assert.equal(new Set(users.map(a=>a.cookie)).size,users.length)
    trial.written=now()-started
    trial.reads=await read(s,users)
  }finally{await end(s)}
  trial.files=readdirSync(join(tmp,'store')).sort()
  if(+restart>0&&i%+restart===0){
    const again=await begin()
    try{trial.restored=await read(again,users)}finally{await end(again)}
  }
  const saved=new DatabaseSync(db,{readOnly:true})
  try{
    assert.equal(saved.prepare('PRAGMA integrity_check').get().integrity_check,'ok')
    assert.equal(saved.prepare('PRAGMA foreign_key_check').all().length,0)
    trial.picks=saved.prepare('SELECT count(*) AS n FROM picks').get().n
    trial.sessions=saved.prepare('SELECT count(*) AS n FROM sessions').get().n
  }finally{saved.close()}
  trial.ms=now()-started
  trial.passed=!trial.failures.length&&trial.posts===+count&&trial.reads===+count&&trial.sessions===+count&&trial.picks===+count&&
    (+restart===0||i%+restart!==0||trial.restored===+count)
  if(!trial.passed){
    trial.logs=logs.slice(-2)
    console.error(i,trial.failures.length,'errors',trial.probes)
  }
  result.trials.push(trial)
  if(i%50===49)console.error('Completed',i+1,result.trials.filter(t=>!t.passed).length,'failed')
  logs=[]
  assert(trial.files.includes('catalog.sqlite'))
  assert(trial.files.every(n=>/^catalog\.sqlite(?:-wal|-shm)?$/.test(n)))
  rmSync(join(tmp,'store'),{recursive:true})
}
try{
  for(let i=0;i<+rounds;i++)await test(i)
  result.passed=result.trials.every(t=>t.passed)
}finally{
  result.ended=time()
  console.log(JSON.stringify(result))
  if(existsSync(tmp))rmSync(tmp,{recursive:true,force:true})
}
