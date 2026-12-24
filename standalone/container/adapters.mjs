// Test the two original production adapters with the packed Linux install.
// The separate scratch runs verify the one-file deployment without Node.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {copyFileSync,cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {dirname,join,resolve} from 'node:path'

const hash=(p,algorithm='sha256')=>createHash(algorithm).update(readFileSync(p)).digest('hex')
const read=p=>JSON.parse(readFileSync(p))
const phases=['node','blood','standalone','node']
const parts=['app','lib','public','tsconfig.json']
const files=['tests/support.mjs','tests/lifecycle.mjs','tests/interrupt-at-create.mjs','tests/streaming.mjs',
  'tests/fixture/tsconfig.json','standalone/tests/service.mjs']
const root=resolve(import.meta.dirname,'../..')

async function local(){
  const id=process.argv[2]??'adapters-'+Date.now()
  const bare=process.argv.includes('--bare')
  assert.match(id,/^[a-z0-9-]+$/)
  const evidence=join(root,'standalone/evidence'),target=join(evidence,id+'.json')
  const builder=read(join(evidence,'builder-02.json'))
  const pkg=read(join(root,'standalone/artifacts/packages/manifest.json'))
  const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
  assert(builder.passed && builder.image===image && builder.result.generator===pkg.generator.sha256)
  const report={started:new Date(),image,platform:'linux/arm64',source:hash(import.meta.filename),files:{},
    framework:pkg.framework.sha256,generator:pkg.generator.sha256,passed:false}
  writeFileSync(target,'',{flag:'wx'})
  const tmp=mkdtempSync(join(root,'.work/standalone/legacy-')),input=join(tmp,'input')
  try{
    mkdirSync(input)
    const put=(from,to)=>{
      mkdirSync(dirname(join(input,to)),{recursive:true})
      copyFileSync(from,join(input,to))
    }
    put(import.meta.filename,'check.mjs')
    for(const name of files) {
      report.files[name]=hash(join(root,name))
      put(join(root,name),name)
    }
    for(const part of parts)cpSync(join(root,'examples/shop',part),join(input,'shop',part),{recursive:true})
    const archive=join(root,'standalone/artifacts/packages',pkg.generator.file)
    assert.equal(hash(archive),report.generator)
    put(archive,'create-bless.tgz')
    for(const {integrity} of builder.blobs){
      assert.match(integrity,/^sha512-[a-zA-Z0-9+/]{86}==$/)
      const key=Buffer.from(integrity.slice(7),'base64').toString('hex')
      const sub=join('_cacache/content-v2/sha512',key.slice(0,2),key.slice(2,4),key.slice(4))
      let file=join(root,'.work/npm',sub)
      if(!existsSync(file))file=join(root,'.work/standalone/builder-blobs',key)
      assert.equal(hash(file,'sha512'),key)
      put(file,'cache/'+sub)
    }
    const args=['run','--rm',...bare?[]:['--init'],'--platform',report.platform,'--network','none','--pull=never','--user','65532:65532',
      '--cap-drop=ALL','--security-opt=no-new-privileges','--mount','type=bind,source='+input+',target=/input,readonly',
      '--workdir','/input',image,'node','check.mjs','--inside']
    report.command=['docker',...args.map(a=>a.replace(input,'<inputs>'))]
    const data=JSON.parse(execFileSync('docker',args,{encoding:'utf8',stdio:'pipe',timeout:300000}))
    report.result=data
    assert.deepEqual(data.leftovers,[])
    assert.equal(data.executable,hash(join(root,'standalone/artifacts/final/linux-arm64/record-shop')))
    assert.equal(data.framework,report.framework)
    assert.deepEqual(data.migration.map(r=>r.engine),phases)
    assert.equal(data.migration.length,4)
    assert(data.migration.every(r=>r.visitors===2&&r.guestIsolated))
    assert(data.lifecycle.passed && data.streaming.passed)
    assert(data.lifecycle.checks.length>=10)
    assert.deepEqual(data.streaming.checks.map(r=>r.engine),['blood','node'])
    report.passed=true
    console.log('Verified Linux lifecycle, streaming and shared SQLite picks through',phases.join(' → '))
  }catch(e){
    report.error=(e.stderr?.toString()??e.message).replaceAll(tmp,'<temporary>').replaceAll(root,'<repo>').slice(0,1600)
    throw Error(report.error)
  }finally{
    report.finished=new Date()
    writeFileSync(target,JSON.stringify(report,null,2)+'\n')
    rmSync(tmp,{recursive:true,force:true})
  }
}

// Run only in the test container. A terminated helper waiting for PID 1 to
// reap it is visible to kill(0) even though it cannot execute any more code.
function leftovers(){
  const rows=[]
  for(const id of readdirSync('/proc').filter(s=>/^\d+$/.test(s))){
    if(+id===process.pid||+id===1)continue
    try{
      const stat=readFileSync('/proc/'+id+'/stat','utf8')
      const [state,parent,group]=stat.slice(stat.lastIndexOf(') ')+2).split(' ')
      rows.push({id:+id,name:stat.slice(stat.indexOf('(')+1,stat.lastIndexOf(')')),state,parent:+parent,group:+group})
    }catch(e){if(e.code!=='ENOENT')throw e}
  }
  return rows
}

async function inside(){
  assert.equal(process.getuid(),65532)
  assert.equal(process.platform+'-'+process.arch,'linux-arm64')
  const home=mkdtempSync('/tmp/check-'),project=join(home,'record-shop')
  const env={PATH:process.env.PATH,HOME:home,LANG:'C.UTF-8',npm_config_offline:'true',npm_config_audit:'false',
    npm_config_userconfig:'/dev/null',npm_config_cache:join(home,'cache'),npm_config_update_notifier:'false'}
  const exec=(cwd,cmd,...args)=>execFileSync(cmd,args,{cwd,env,encoding:'utf8',timeout:120000})
  cpSync('cache',env.npm_config_cache,{recursive:true})
  exec(home,'tar','-xzf','/input/create-bless.tgz')
  exec(home,'node','package/bin/create-bless.mjs',project,'--offline')
  const framework=hash(join(project,'vendor/blessjs.tgz'))
  const bin=join(project,'node_modules/blessjs/bin/bless.mjs')
  const report={arch:process.arch,node:process.version,uid:process.getuid(),framework,migration:[]}
  Object.assign(env,{BLESS_TEST_CLI:bin,BLESS_TEST_TREE:project,BLESS_TEST_SHA:framework,BLESS_EVIDENCE_ROOT:join(home,'out')})
  for(const script of ['lifecycle','streaming']){
    try{exec('/input','node','tests/'+script+'.mjs')}
    catch(e){
      console.error(script+' process states immediately after driver failure',JSON.stringify(leftovers()))
      await wait(500)
      console.error('Process states 500 ms later',JSON.stringify(leftovers()))
      throw e
    }
    report[script]=read(join(home,'out/integration/packed-'+script+'.json'))
  }
  const {serve}=await import('./tests/support.mjs')
  const {launch}=await import('./standalone/tests/service.mjs')
  for(const part of parts){
    const to=join(project,part)
    rmSync(to,{recursive:true,force:true})
    cpSync(join('shop',part),to,{recursive:true})
  }
  exec(project,'npm','run','build','--','--standalone')
  const binary=join(project,'dist/record-shop')
  report.executable=hash(binary)
  exec(project,'npm','run','build')
  const database=join(home,'picks.sqlite')
  env.BLESS_SHOP_DB=database
  const slugs=['blue-hour','melt-index','after-rain']
  const users=[{},{}]
  for(const [n,engine] of phases.entries()){
    const server=engine==='standalone'?await launch(binary,{cwd:home,env:{BLESS_SHOP_DB:database}}):
      await serve(project,{engine,bin,env})
    const visit=async(user,slug,path='/api/records')=>{
      const headers={'content-type':'application/json'}
      if(user.cookie)headers.cookie=user.cookie
      const res=await server.get(path,{headers,...slug?{method:'POST',body:JSON.stringify({slug,saved:true})}:{}})
      assert.equal(res.status,200)
      assert.equal(res.headers.get('x-bless-engine'),engine)
      if(slug&&!user.cookie)user.cookie=res.headers.get('set-cookie').split(';')[0]
      return path==='/api/records'?(await res.json()).picks.sort():(await res.text()).split('</main>')[0]
    }
    try{
      if(!n)for(const [i,user] of users.entries()) {
        assert.deepEqual(await visit(user,slugs[i]),[slugs[i]])
        assert.match(user.cookie,/^runout=[a-f0-9]{48}$/)
      }
      assert.notEqual(users[0].cookie,users[1].cookie)
      if(n===1)await visit(users[0],slugs[2])
      if(n===2)await visit(users[1],slugs[2])
      const counts=[]
      for(const [i,user] of users.entries()){
        const expected=[slugs[i],...n>i?[slugs[2]]:[]].sort()
        const current=await visit(user)
        assert.deepEqual(current,expected)
        const main=await visit(user,null,'/saved')
        for(const slug of slugs)assert.equal(main.includes('data-save="'+slug+'"'),expected.includes(slug))
        counts.push(current.length)
      }
      assert.deepEqual(await visit({}),[])
      report.migration.push({engine,visitors:2,guestIsolated:true,counts})
    }finally{await server.stop()}
  }
  await wait(200)
  report.leftovers=leftovers()
  process.stdout.write(JSON.stringify(report))
}
if(process.argv[2]==='--inside'){assert.equal(import.meta.filename,'/input/check.mjs');await inside()}
else await local()
