// Exercise the installed generator on an amd64 Linux development machine.
// Keep the two original arm64 build receipts independently reproducible.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync,spawnSync} from 'node:child_process'
import {existsSync,mkdtempSync,mkdirSync,readFileSync,renameSync,rmSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'

const root=resolve(import.meta.dirname,'../..')
const sha=v=>createHash('sha256').update(v).digest('hex')
const digest=f=>sha(readFileSync(f))
const json=path=>JSON.parse(readFileSync(path,'utf8'))
const auditFiles=['standalone/container/developer.mjs','standalone/container/builder.mjs',
  'tests/support.mjs','standalone/tests/service.mjs']
const readyURL='http://127.0.0.1:'
const cli=['dev','start']

// Called only inside the unprivileged, network-disabled developer image.
export async function exercise(home,env,run){
  assert.equal(process.platform+'-'+process.arch,'linux-x64')
  const {serve,eventually}=await import('./support.mjs')
  const {launch}=await import('./service.mjs')
  const app=join(home,'starter'),shop=join(home,'record-shop')
  const bin=cwd=>join(cwd,'node_modules/blessjs/bin/bless.mjs')
  const report={defaultDiagnostics:[],watch:[],steps:[]}
  for(const mode of cli){
    const res=spawnSync(process.execPath,[bin(app),mode,'--port','0'],{cwd:app,env,timeout:20000,encoding:'utf8'})
    assert.equal(res.status,1)
    assert.match(res.stderr,/No bundled Blood listener for linux-x64.*--engine node/)
    assert(!res.stdout.includes(readyURL))
    report.defaultDiagnostics.push({mode,code:res.status,message:res.stderr.trim()})
  }
  const page=join(app,'app/page.tsx')
  const original=readFileSync(page,'utf8')
  const replacement=original.replace('const greeting = "Hello"','const greeting = "Édit Ω"')
  assert.notEqual(replacement,original)
  const dev=await serve(app,{engine:'node',mode:'dev',bin:bin(app),env})
  try{
    for(const [edit,expected] of [['start','Hello'],['write','Édit Ω'],['rename','Hello']]){
      if(edit==='write')writeFileSync(page,replacement)
      if(edit==='rename'){
        const pending=join(app,'replace.tmp')
        writeFileSync(pending,original)
        renameSync(pending,page)
      }
      const visible=await eventually(async()=>{
        const r=await dev.get('/')
        const html=await r.text()
        return r.status===200 && r.headers.get('x-bless-engine')==='node' &&
          html.replaceAll('<!-- -->','').includes('<h1>'+expected+', <em>world.</em>')
      },15000)
      assert(visible)
      report.watch.push(edit)
    }
  }finally{await dev.stop()}
  assert.equal(readFileSync(page,'utf8'),original)
  const binary=join(shop,'dist/record-shop')
  const id=digest(binary)
  run(shop,'npm','run','build')
  assert.equal(digest(binary),id)
  report.executable=id
  const db=join(home,'picks.sqlite')
  const users=[{slug:'blue-hour'},{slug:'melt-index'}]
  const order=['node','standalone','node']
  for(const [n,engine] of order.entries()){
    const s=engine==='standalone'?
      await launch(binary,{env:{BLESS_SHOP_DB:db},cwd:home,workers:8}):
      await serve(shop,{engine,bin:bin(shop),env:{...env,BLESS_SHOP_DB:db}})
    try{
      assert(s.url.startsWith(readyURL))
      const picks=async(user={},change={})=>{
        const headers={'content-type':'application/json'}
        if(user.cookie)headers.cookie=user.cookie
        const r=await s.get('/api/records',{headers,...change.slug?{method:'POST',body:JSON.stringify(change)}:{}})
        assert.equal(r.status,200)
        assert.equal(r.headers.get('x-bless-engine'),engine)
        if(change.slug&&!user.cookie)user.cookie=r.headers.get('set-cookie')?.split(';')[0]
        return (await r.json()).picks.sort()
      }
      if(n===0){
        for(const u of users){
          assert.deepEqual(await picks(u,{slug:u.slug,saved:true}),[u.slug])
          assert.match(u.cookie,/^runout=[a-f0-9]{48}$/)
        }
        assert.notEqual(users[0].cookie,users[1].cookie)
      }else if(n===1){
        for(const u of users)assert.deepEqual(await picks(u),[u.slug])
        assert.deepEqual(await picks(users[0],{slug:'after-rain',saved:true}),['after-rain','blue-hour'])
        assert.deepEqual(await picks(users[1],{slug:users[1].slug,saved:false}),[])
      }
      const counts=[]
      for(const [i,u] of users.entries()){
        const expected=n===0?[u.slug]:i===0?['after-rain','blue-hour']:[]
        assert.deepEqual(await picks(u),expected)
        const response=await s.get('/saved',{headers:{cookie:u.cookie}})
        assert.equal(response.status,200)
        assert.equal(response.headers.get('x-bless-engine'),engine)
        const html=await response.text()
        const data=JSON.parse(html.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1])
        assert.deepEqual(data.data.initial.sort(),expected)
        counts.push(expected.length)
      }
      assert.deepEqual(await picks(),[])
      report.steps.push({engine,counts,visitors:2,guestIsolated:true})
    }finally{await s.stop()}
  }
  assert.equal(digest(binary),id)
  return report
}

// Use the original input filter and SHA-512 checks. A private copy changes
// only the chosen CPU, adds the test driver and runs the extra checks.
// The assembly loop still produces both Linux targets from each project.
export function prepare(){
  const files=Object.fromEntries(auditFiles.map(f=>[f,digest(join(root,f))]))
  let source=readFileSync(join(root,auditFiles[1]),'utf8')
  const edit=(before,after)=>{
    assert.equal(source.split(before).length,2,before)
    source=source.replace(before,()=>after)
  }
  edit("platform:'linux/arm64'","platform:'linux/amd64'")
  edit("item.cpu.includes('arm64')","item.cpu.includes('x64')")
  edit("assert.equal(result.arch,'arm64')","assert.equal(result.arch,'x64')")
  edit('function inside(){','async function inside(){')
  edit(';inside()}', ';await inside()}')
  edit("const args=['run','--pull=never'",`
    for(const [original,out] of Object.entries({
      'standalone/container/developer.mjs':'developer.mjs',
      'tests/support.mjs':'support.mjs','standalone/tests/service.mjs':'service.mjs'
    }))copyFileSync(join(root,original),join(input,out))
    record.files=${JSON.stringify(files)}
    record.docker=execFileSync('docker',['version','--format','{{.Server.Version}} {{.Server.Os}}/{{.Server.Arch}}'],{encoding:'utf8'}).trim()
    const args=['run','--init','--pull=never'`)
  edit('process.stdout.write(JSON.stringify(result))',`
    const {exercise}=await import('./developer.mjs')
    result.test=await exercise(base,env,run)
    process.stdout.write(JSON.stringify(result))`)
  return {source,files}
}

export function verify(row){
  const {source,files}=prepare()
  assert.equal(sha(source),row.source)
  assert.deepEqual(row.files,files)
  assert(row.passed && row.finished>row.started)
  assert.equal(row.platform,'linux/amd64')
  assert(row.command.includes('--init') && row.command.includes('--pull=never'))
  assert.equal(row.command[row.command.indexOf('--network')+1],'none')
  assert.equal(row.command[row.command.indexOf('--user')+1],'65532:65532')
  assert.equal(row.network,'none')
  const original=json(join(root,'standalone/evidence/builder-02.json'))
  assert.equal(row.image,original.image)
  const {test,builds,arch,...meta}=row.result
  const {builds:baseline,arch:initialArch,...previous}=original.result
  assert.equal(arch,'x64')
  assert.equal(initialArch,'arm64')
  assert.deepEqual(meta,previous)
  assert.equal(builds.length,4)
  for(const [i,b] of builds.entries()){
    const {command,ranInspector,...a}=b
    const {command:otherCommand,ranInspector:otherInspector,...ref}=baseline[i]
    assert.deepEqual(a,ref)
    assert.equal(!!ranInspector,b.target==='linux-x64')
    assert.deepEqual(command,['npm','run','build','--','--standalone',...ranInspector?[]:['--target','linux-arm64']])
    assert.equal(b.sha256,digest(join(root,'standalone/artifacts/final',b.target,b.name)))
  }
  const lock=json(join(root,'packages/create-bless/locked-deps.json'))
  const blobs=Object.entries(lock.packages).filter(([k,v])=>k && k!=='node_modules/blessjs'&&
    (!v.os||v.os.includes('linux'))&&(!v.cpu||v.cpu.includes('x64')))
    .map(([name,{version,integrity}])=>({name,version,integrity}))
  assert.deepEqual(row.blobs,blobs)
  assert.equal(test.executable,builds[3].sha256)
  assert.deepEqual(test.defaultDiagnostics.map(s=>s.mode),cli)
  for(const d of test.defaultDiagnostics)assert(d.code===1 && d.message.includes('--engine node'))
  assert.deepEqual(test.watch,['start','write','rename'])
  assert.deepEqual(test.steps.map(t=>[t.engine,...t.counts]),[['node',1,1],['standalone',2,0],['node',2,0]])
  assert(test.steps.every(s=>s.visitors===2 && s.guestIsolated))
  return {builder:row.docker,platform:row.platform,identical:builds.length,blobs:blobs.length,
    modes:test.steps.map(t=>t.engine),development:'--engine node',legacyBloodAvailable:false}
}

if(process.argv[1]===import.meta.filename){
  const [label,mode]=process.argv.slice(2)
  assert.match(label,/^[a-z0-9-]+$/)
  assert(mode===undefined||mode==='--check'||mode==='--fetch')
  const ledger=join(root,'standalone/evidence',label+'.json')
  if(mode!=='--check'){
    const {source}=prepare()
    mkdirSync(join(root,'.work/standalone'),{recursive:true})
    const folder=mkdtempSync(join(root,'.work/x64-builder-'))
    const script=join(folder,'check.mjs')
    assert.equal(resolve(folder,'../..'),root)
    assert(!existsSync(ledger))
    writeFileSync(script,source)
    try{
      execFileSync(process.execPath,[script,label,...mode?[mode]:[]],{stdio:'inherit',cwd:root})
    }finally{rmSync(folder,{recursive:true,force:true})}
  }
  console.log(verify(json(ledger)))
}
