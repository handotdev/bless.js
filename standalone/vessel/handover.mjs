// Start one process at a time. No SQLite inspector may touch the WAL
// between a forced exit and the next adapter's first request.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,realpathSync,rmSync,existsSync,statSync,readdirSync,chmodSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {root,artifacts,evidence,here,label,json,make,save,print,stamp,hash,copy,digest,recording,replay} from './shared.mjs'
import {install,inputs,command} from './apps.mjs'
import {published,proof} from './release.mjs'
import {packageEnv} from './pack.mjs'
import {launch} from '../tests/service.mjs'
import {snapshot} from '../tests/helpers.mjs'
import {serve} from '../../tests/support.mjs'

const target='darwin-arm64'
const steps=[
  ['node','create',0],['blood','add',0],['standalone','swap',8,true],
  ['node','remove',0],['standalone','add',1,true],['blood','remove',0],
  ['standalone','add',8],['standalone','read',1]
]
const output=tag=>join(evidence,'database',label(tag)+'.json')
const shipped=join(artifacts,target,'record-shop')
async function test(tag){
  assert.equal(process.platform+'-'+process.arch,target)
  const {DatabaseSync}=await import('node:sqlite')
  const {source,log}=recording()
  for(const f of ['tests/support.mjs','standalone/tests/helpers.mjs','standalone/tests/service.mjs',
    ...['apps','pack','create','handover'].map(s=>'standalone/vessel/'+s+'.mjs')])log(f)
  const pkg=join(artifacts,'packages'),release=published()
  const {framework,generator}=json(log(join(pkg,'manifest.json')))
  const r={tag,started:stamp(),node:process.version,source,target,release:release.tag,
    generator:generator.sha256,framework:framework.sha256,binary:digest(shipped),tests:[],passed:false}
  const area=realpathSync(mkdtempSync(join(tmpdir(),'vessel-data-')))
  const home=make(join(area,'home')),cwd=make(join(area,'empty'))
  const db=join(area,'owned data','saved.sqlite')
  const other=join(area,'unused.sqlite')
  const env=packageEnv(home)
  const users=Array.from({length:32},(_,n)=>({n,picks:[]}))
  const all=async fn=>{
    const results=await Promise.allSettled(users.map(fn))
    for(const result of results)if(result.status==='rejected')throw result.reason
  }
  function state(){
    const lists=users.map(u=>u.picks)
    return {sets:new Set(lists.map(p=>JSON.stringify([...p].sort()))).size,
      picks:lists.flat().length,sha256:hash(JSON.stringify(lists))}
  }
  try{
    const {app}=install(pkg,area,'record-shop',env,log)
    r.inputs=inputs(app).sha256
    assert.equal(r.inputs,json(log(join(proof(release.tag),'record-shop-inputs.json'))).sha256)
    const exe=copy(shipped,join(area,'Saved albums – 音'))
    chmodSync(exe,0o555)
    const bin=join(app,'node_modules/vesseljs/bin/vessel.mjs')
    command(app,env,'npm','run','build')
    assert(!existsSync(db))
    for(const [engine,action,workers,abrupt=false] of steps){
      const row={engine,action,workers,abrupt,started:stamp(),reads:0,writes:0,guests:0,before:state()}
      const config=engine==='blood'?{BLESS_SHOP_DB:db}:{VESSEL_SHOP_DB:db,BLESS_SHOP_DB:other}
      const s=engine==='standalone'?await launch(exe,{cwd,env:config,workers}):
        await serve(app,{bin,engine,env:{...env,...config}})
      let stopped=false
      try{
        const visit=async(user,slug,saved=true)=>{
          const headers={origin:s.url}
          if(user.cookie)headers.cookie=user.cookie
          if(slug)headers['content-type']='application/json'
          const response=await s.get('/api/records',{headers,...slug?{method:'POST',body:JSON.stringify({slug,saved})}:{}})
          assert.equal(response.status,200)
          assert.equal(response.headers.get('x-bless-engine'),engine)
          assert.equal(response.headers.get('cache-control'),'private, no-store')
          const token=response.headers.get('set-cookie')
          if(!user.cookie&&slug&&saved){
            assert(token&&/^runout=[a-f0-9]{48};/.test(token))
            user.cookie=token.split(';')[0]
          }else assert.equal(token,null)
          if(slug){
            if(!saved)user.picks=user.picks.filter(v=>v!==slug)
            else if(!user.picks.includes(slug))user.picks.unshift(slug)
            row.writes++
          }else row.reads++
          assert.deepEqual((await response.json()).picks,user.picks)
        }
        const inspect=async user=>{
          await visit(user)
          const r=await s.get('/saved',{headers:user.cookie?{cookie:user.cookie}:{}})
          assert.equal(r.status,200)
          assert.equal(r.headers.get('x-bless-engine'),engine)
          assert.equal(r.headers.get('cache-control'),'private, no-store')
          const html=await r.text()
          assert.deepEqual(snapshot(html).data.initial,user.picks)
          const visible=[...html.split('</main>')[0].matchAll(/data-save="([a-z-]+)"/g)].map(m=>m[1])
          assert.deepEqual(visible,user.picks)
          if(!user.cookie)row.guests++
          row.reads++
        }
        const verify=async()=>{await all(inspect);await inspect({picks:[]})}
        if(action!=='create')await verify()
        if(action==='create'){
          const slugs=['melt-index','after-rain','soft-focus','here-again','kite-season']
          await all(async u=>{
            await visit(u,'blue-hour')
            for(const [bit,name] of slugs.entries())if(u.n&(1<<bit))await visit(u,name)
          })
        }else if(action==='swap'){
          await all(u=>visit(u,'blue-hour',false))
          await all(u=>visit(u,'field-work'))
        }else if(action!=='read')await all(u=>visit(u,'basin-street',action==='add'))
        if(abrupt){
          assert(engine==='standalone'&&s.child.kill('SIGKILL'))
          stopped=true
          const [code,signal]=await s.closed
          assert(code===null&&signal==='SIGKILL')
          row.signal=signal
          row.walBytes=statSync(db+'-wal').size
          assert(row.walBytes>32)
        }else if(action!=='read')await verify()
        assert.equal(new Set(users.map(u=>u.cookie)).size,32)
        assert.equal(state().sets,32)
        row.after=state()
      }finally{if(!stopped)await s.stop()}
      assert(!existsSync(other))
      assert.deepEqual(readdirSync(cwd),[])
      row.ended=stamp()
      console.log(engine,action,row.writes,'writes',row.reads,'reads',row.after.picks,'picks',row.signal??'')
      r.tests.push(row)
    }
    const file=new DatabaseSync(db,{readOnly:true})
    try{
      const rows=table=>file.prepare('SELECT count(*) AS n FROM '+table).get().n
      r.database={integrity:file.prepare('PRAGMA integrity_check').get().integrity_check,
        violations:file.prepare('PRAGMA foreign_key_check').all().length,sessions:rows('sessions'),picks:rows('picks')}
      assert.deepEqual(r.database,{integrity:'ok',violations:0,sessions:32,picks:state().picks})
    }finally{file.close()}
    assert.equal(digest(exe),r.binary)
    r.passed=true
  }finally{
    r.ended=stamp()
    save(output(tag),print(r))
    rmSync(area,{recursive:true,force:true})
  }
}
export function handover(tag){
  const f=output(tag),r=json(f)
  assert(r.tag===tag&&r.target===target&&r.passed)
  assert.equal(r.binary,digest(shipped))
  const release=json(join(proof(published().tag),'release.json'))
  assert.deepEqual([r.release,r.generator,r.framework],[release.tag,release.generator,release.framework])
  assert.equal(r.inputs,json(join(proof(release.tag),'record-shop-inputs.json')).sha256)
  replay(r.source)
  assert.equal(r.tests.length,steps.length)
  let reads=0,writes=0
  for(const [i,[engine,action,workers,abrupt=false]] of steps.entries()){
    const t=r.tests[i]
    assert.deepEqual([t.engine,t.action,t.workers,t.abrupt],[engine,action,workers,abrupt])
    if(i)assert.deepEqual(t.before,r.tests[i-1].after)
    assert.equal(t.after.sets,32)
    assert.equal(t.guests,abrupt||action==='read'||action==='create'?1:2)
    assert.equal(t.reads,t.guests*66)
    assert.equal(t.writes,action==='read'?0:action==='swap'?64:action==='create'?112:32)
    reads+=t.reads
    writes+=t.writes
    if(abrupt)assert(t.signal==='SIGKILL'&&t.walBytes>32)
    if(action==='read')assert.deepEqual(t.before,t.after)
  }
  assert.deepEqual(r.database,{integrity:'ok',violations:0,sessions:32,picks:144})
  return {tag,reads,writes,database:r.database,receipt:digest(f)}
}
if(process.argv[1]===import.meta.filename){
  const [tag,flag]=process.argv.slice(2)
  if(flag!=='--check')await test(tag)
  console.log(handover(tag))
}
