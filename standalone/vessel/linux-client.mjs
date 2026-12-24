// Inside a disconnected Node development container, separate from the
// one-file isolation tests. No checkout, package metadata cache or compiler.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {cpSync,existsSync,mkdtempSync,readFileSync,readdirSync,renameSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {serve,eventually} from './support.mjs'
import {launch} from './service.mjs'

assert.equal(process.platform,'linux')
assert.equal(process.getuid(),65532)
assert.equal(process.version,'v22.18.0')
assert.equal(import.meta.filename,'/input/linux-client.mjs')
assert(!existsSync('/node_modules')&&!existsSync('/tmp/node_modules'))
const target='linux-'+process.arch
const home=mkdtempSync('/tmp/Developer Ω ')
const env={HOME:home,PATH:process.env.PATH,LANG:'C.UTF-8',npm_config_cache:join(home,'cache'),
  npm_config_userconfig:'/dev/null',npm_config_offline:'true',npm_config_update_notifier:'false'}
const run=(cwd,cmd,...args)=>execFileSync(cmd,args,{cwd,env,timeout:180000,encoding:'utf8'}).trim()
const read=f=>readFileSync(f,'utf8')
const digest=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const tools=run(home,'sh','-c','for t in blood bloodc cc gcc clang ld make cargo; do command -v "$t" || :; done')
assert.equal(tools,'')
const g='/input/create-vessel.tgz'
const report={target,node:process.version,npm:run(home,'npm','--version'),uid:process.getuid(),
  compilerInPath:false,generator:digest(g),builds:[],watch:[],visits:[]}
cpSync('/input/cache',env.npm_config_cache,{recursive:true})
run(home,'tar','-xzf',g)
const cli=app=>join(app,'node_modules/vesseljs/bin/vessel.mjs')
for(const name of ['starter','record-shop']){
  const app=join(home,name)
  const install=run(home,'node','package/bin/create-vessel.mjs',name,'--offline')
  assert(install.includes('Vessel is ready'))
  const sdk=digest(join(app,'vendor/vesseljs.tgz'))
  const lock=join(app,'package-lock.json'),locked=digest(lock)
  if(name==='record-shop')for(const dir of ['app','lib','public','tsconfig.json']){
    const path=join(app,dir)
    rmSync(path,{force:true,recursive:true})
    cpSync(join('/input/shop',dir),path,{recursive:true})
  }
  for(const platform of [target==='linux-x64'?'linux-arm64':'linux-x64',target]){
    const native=target===platform
    const args=['run','build','--','--standalone',...native?[]:['--target',platform]]
    const result=run(app,'npm',...args)
    assert(result.includes(platform)&&result.includes('./dist/'+name)&&result.includes('Vessel')&&result.includes('V8'))
    assert.deepEqual(readdirSync(join(app,'dist')),[name])
    const file=join(app,'dist',name)
    const data=JSON.parse(read(join(app,'.vessel/build/standalone.json')))
    assert.equal(data.sha256,digest(file))
    assert.equal(data.target,platform)
    assert.equal(locked,digest(lock))
    if(native){
      const info=JSON.parse(run(home,file,'--inspect'))
      assert.equal(info.name,name)
      assert.equal(info.target,platform)
      assert.equal(info.framework,'Vessel')
    }
    report.builds.push({name,sdk,target:platform,sha256:data.sha256,host:data.hostSha256,
      bytes:data.bytes,lock:locked,command:['npm',...args],ranInspector:native})
    console.error(name,platform,data.sha256)
  }
}

const starter=join(home,'starter'),shop=join(home,'record-shop')
const page=join(starter,'app/page.tsx'),original=read(page)
for(const engine of ['blood','node']){
  const service=await serve(starter,{engine,bin:cli(starter),mode:'dev',env})
  try{
    for(const change of ['cold','write','rename']){
      const expected=change==='write'?'Édit Ω':'Hello'
      if(change==='write')writeFileSync(page,original.replace('const greeting = "Hello"','const greeting = "Édit Ω"'))
      if(change==='rename'){
        const swap=join(starter,'swap.tmp')
        writeFileSync(swap,original)
        renameSync(swap,page)
      }
      await eventually(async()=>{
        const res=await service.get('/')
        const body=await res.text()
        return res.status===200&&res.headers.get('x-bless-engine')===engine&&
          body.replaceAll('<!-- -->','').includes('<h1>'+expected+', <em>world.</em>')&&body.includes('Vessel')
      },15000)
      report.watch.push({engine,change})
    }
    assert.equal(read(page),original)
  }finally{await service.stop()}
}
const binary=join(shop,'dist/record-shop'),id=digest(binary)
assert(run(shop,'npm','run','build').includes('Vessel'))
assert.equal(digest(binary),id)
const db=join(home,'picks.sqlite')
const users=[{slug:'blue-hour'},{slug:'melt-index'}]
for(const [index,engine] of ['blood','standalone','node','blood'].entries()){
  const service=engine==='standalone'?await launch(binary,{cwd:home,env:{VESSEL_SHOP_DB:db},workers:4}):
    await serve(shop,{engine,bin:cli(shop),env:{...env,VESSEL_SHOP_DB:db}})
  try{
    const query=async(user={},body)=>{
      const headers={'content-type':'application/json'}
      if(user.cookie)headers.cookie=user.cookie
      const res=await service.get('/api/records',{headers,...body?{method:'POST',body:JSON.stringify(body)}:{}})
      assert.equal(res.status,200)
      assert.equal(res.headers.get('x-bless-engine'),engine)
      if(body&&!user.cookie)user.cookie=res.headers.get('set-cookie')?.split(';')[0]
      return (await res.json()).picks.sort()
    }
    if(index===0){
      for(const u of users){
        assert.deepEqual(await query(u,{slug:u.slug,saved:true}),[u.slug])
        assert.match(u.cookie,/^runout=[a-f0-9]{48}$/)
      }
      assert.notEqual(users[0].cookie,users[1].cookie)
    }else if(index===1){
      for(const u of users)assert.deepEqual(await query(u),[u.slug])
      assert.deepEqual(await query(users[0],{slug:'after-rain',saved:true}),['after-rain','blue-hour'])
      assert.deepEqual(await query(users[1],{slug:'melt-index',saved:false}),[])
    }
    const counts=[]
    for(const [i,u] of users.entries()){
      const want=index===0?[u.slug]:i===0?['after-rain','blue-hour']:[]
      assert.deepEqual(await query(u),want)
      const res=await service.get('/saved',{headers:{cookie:u.cookie}})
      assert.equal(res.status,200)
      assert.equal(res.headers.get('x-bless-engine'),engine)
      const html=await res.text()
      const snapshot=JSON.parse(html.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1])
      assert.deepEqual(snapshot.data.initial.sort(),want)
      const page=html.match(/<main\b[^]*?<\/main>/)[0]
      for(const [slug,title] of [['after-rain','After Rain'],['melt-index','Melt Index'],['blue-hour','Blue Hour']])
        assert.equal(page.includes(title),want.includes(slug))
      counts.push(want.length)
    }
    assert.deepEqual(await query(),[])
    assert(existsSync(db))
    report.visits.push({engine,counts,guestIsolated:true})
  }finally{await service.stop()}
}
assert.equal(digest(binary),id)
process.stdout.write(JSON.stringify(report))
