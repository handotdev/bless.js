// One local SQLite store, one active server at a time. Terminate our own
// temporary standalone child only after every write has been acknowledged.
// Leave the WAL alone until the ordinary renderer reopens the store.
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,copyFileSync,mkdirSync,realpathSync,cpSync,statSync,
  rmSync,renameSync,chmodSync,readdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {DatabaseSync} from 'node:sqlite'
import {root,json,execute,digest,serve} from '../../tests/support.mjs'
import {launch} from './service.mjs'
import {snapshot,hash} from './helpers.mjs'

const label=process.argv[2]
assert(label && /^[a-z0-9-]+$/.test(label))
const platform=process.platform+'-'+process.arch
assert.equal(platform,'darwin-arm64')
const base=join(root,'standalone'),output=join(base,'evidence',label+'.json')
const packages=join(base,'artifacts/packages')
const {framework,generator}=json(join(packages,'manifest.json'))
const shipped=join(base,'artifacts/final',platform,'record-shop')
const sourceFiles=['standalone/tests/recover-shop.mjs','standalone/tests/service.mjs',
  'tests/support.mjs','standalone/tests/helpers.mjs']
const report={started:new Date(),platform,node:process.version,command:process.argv.slice(2),
  files:Object.fromEntries(sourceFiles.map(f=>[f,digest(join(root,f))])),
  generator:generator.sha256,framework:framework.sha256,executable:digest(shipped),steps:[],passed:false}
assert.equal(report.generator,digest(join(packages,generator.file)))
assert.equal(report.framework,digest(join(packages,framework.file)))
writeFileSync(output,'',{flag:'wx'})
const save=()=>writeFileSync(output,JSON.stringify(report,null,2)+'\n')
const area=realpathSync(mkdtempSync(join(tmpdir(),'bless-recover-')))
const home=join(area,'home'),project=join(area,'record-shop'),cwd=join(area,'empty')
const binary=join(area,'Store – 音'),bin=join(project,'node_modules/blessjs/bin/bless.mjs')
const db=join(area,'owned data','picks.sqlite')
const env={HOME:home,PATH:process.env.PATH,LANG:'en_US.UTF-8',npm_config_cache:join(root,'.work/npm'),
  npm_config_offline:'true',npm_config_userconfig:'/dev/null',npm_config_update_notifier:'false',npm_config_audit:'false'}
const users=Array.from({length:32},(_,index)=>({index,picks:[]}))
const visitAll=async task=>{
  const responses=await Promise.allSettled(users.map(task))
  for(const r of responses)if(r.status==='rejected')throw r.reason
}
const names=['melt-index','after-rain','soft-focus','here-again','kite-season']
const steps=[
  {engine:'node',change:'create'},
  {engine:'blood',change:'add'},
  {engine:'standalone',workers:8,change:'swap',abrupt:true},
  {engine:'node',change:'remove'},
  {engine:'standalone',workers:1,change:'add'},
  {engine:'blood',change:'read'}
]
function counts() {
  const picks=users.map(u=>u.picks)
  return {sets:new Set(picks.map(list=>JSON.stringify([...list].sort()))).size,
    picks:picks.flat().length,orderDigest:hash(JSON.stringify(picks))}
}
async function exercise(options){
  const {engine,workers,change,abrupt}=options
  const run={...options,writes:0,reads:0,guestChecks:0}
  const access={BLESS_SHOP_DB:db}
  const server=engine==='standalone'?await launch(binary,{cwd,env:access,workers}):
    await serve(project,{engine,bin,env:{...env,...access}})
  let killed=false
  try{
    const visit=async(user,slug,saved=true)=>{
      const headers={origin:server.url}
      if(user.cookie)headers.cookie=user.cookie
      if(slug)headers['content-type']='application/json'
      const r=await server.get('/api/records',{headers,...slug?{method:'POST',body:JSON.stringify({slug,saved})}:{}})
      assert.equal(r.status,200)
      assert.equal(r.headers.get('x-bless-engine'),engine)
      assert.equal(r.headers.get('cache-control'),'private, no-store')
      const token=r.headers.get('set-cookie')
      if(!user.cookie&&slug&&saved){
        assert(token && /^runout=[0-9a-f]{48};/.test(token))
        user.cookie=token.split(';')[0]
      }else assert.equal(token,null)
      if(slug){
        if(saved&&!user.picks.includes(slug))user.picks.unshift(slug)
        if(!saved)user.picks=user.picks.filter(s=>s!==slug)
        run.writes++
      }else run.reads++
      assert.deepEqual((await r.json()).picks,user.picks)
    }
    const inspect=async user=>{
      await visit(user)
      const r=await server.get('/saved',{headers:user.cookie?{cookie:user.cookie}:{}})
      assert.equal(r.status,200)
      assert.equal(r.headers.get('x-bless-engine'),engine)
      assert.equal(r.headers.get('cache-control'),'private, no-store')
      const html=await r.text()
      assert.deepEqual(snapshot(html).data.initial,user.picks)
      const main=html.split('</main>')[0]
      const buttons=[...main.matchAll(/data-save="([a-z-]+)"/g)].map(m=>m[1])
      assert.deepEqual(buttons,user.picks)
      if(!user.cookie)run.guestChecks++
      run.reads++
    }
    const verify=async()=>{
      await visitAll(inspect)
      await inspect({picks:[]})
    }
    // Read via the adapter first. A separate SQLite connection would affect recovery.
    if(change!=='create')await verify()
    run.before=counts()
    if(change==='create'){
      await visitAll(async user=>{
        await visit(user,'blue-hour')
        for(const [bit,slug] of names.entries())if(user.index&(1<<bit))await visit(user,slug)
      })
    }else if(change==='add')await visitAll(user=>visit(user,'basin-street'))
    else if(change==='swap'){
      await visitAll(user=>visit(user,'blue-hour',false))
      await visitAll(user=>visit(user,'field-work'))
    }else if(change==='remove')await visitAll(user=>visit(user,'basin-street',false))
    else assert.equal(change,'read')
    if(abrupt){
      // No intervening read, SQLite inspection, grace period or checkpoint.
      assert.equal(engine,'standalone')
      assert(server.child.kill('SIGKILL'))
      killed=true
      const [code,signal]=await server.closed
      assert.equal(code,null)
      assert.equal(signal,'SIGKILL')
      run.signal=signal
      run.walBytes=statSync(db+'-wal').size
      assert(run.walBytes>32)
    }else if(change!=='read')await verify()
    assert.equal(new Set(users.map(u=>u.cookie)).size,users.length)
    run.after=counts()
    assert.equal(run.after.sets,users.length)
    assert(run.guestChecks>0)
  }finally{
    if(!killed)await server.stop()
  }
  report.steps.push(run)
  save()
  console.log(engine,change,run.writes,'writes,',run.reads,'reads,',run.after.picks,'picks',run.signal||'')
}
try {
  mkdirSync(home)
  mkdirSync(cwd)
  execute('npm',['run','create:standalone','--',project,'--offline'],root,env)
  assert.equal(digest(join(project,'vendor/blessjs.tgz')),report.framework)
  for(const f of ['app','lib','public','tsconfig.json']){
    const path=join(project,f)
    if(existsSync(path))renameSync(path,join(area,'starter-'+f))
    cpSync(join(root,'examples/shop',f),path,{recursive:true})
  }
  execute('npm',['run','build','--','--standalone'],project,env)
  assert.equal(digest(join(project,'dist/record-shop')),report.executable)
  copyFileSync(shipped,binary)
  chmodSync(binary,0o555)
  assert.equal(digest(binary),report.executable)
  execute('npm',['run','build'],project,env)
  assert(!existsSync(db))
  for(const step of steps)await exercise(step)
  for(let i=1;i<steps.length;i++)assert.deepEqual(report.steps[i].before,report.steps[i-1].after)
  assert.deepEqual(readdirSync(cwd),[])
  const file=new DatabaseSync(db,{readOnly:true})
  try{
    const row=table=>file.prepare('SELECT COUNT(*) AS n FROM '+table).get().n
    report.database={ok:file.prepare('PRAGMA integrity_check').get().integrity_check,
      violations:file.prepare('PRAGMA foreign_key_check').all().length,sessions:row('sessions'),picks:row('picks')}
    assert.deepEqual(report.database,{ok:'ok',violations:0,sessions:users.length,picks:counts().picks})
  }finally{file.close()}
  report.passed=true
} catch(e) {
  report.error=e.message.replaceAll(area,'<test>').replaceAll(root,'<repo>/').replace(/[\da-f]{48}/gi,'<opaque>').slice(0,600)
  throw e
} finally {
  report.ended=new Date()
  save()
  if(report.passed)rmSync(area,{recursive:true,force:true})
}
