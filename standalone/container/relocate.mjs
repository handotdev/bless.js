// Rotate clean serving containers and architectures around the same user data.
// The client shares only the otherwise-disconnected loopback namespace.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID} from 'node:crypto'
import {chmodSync,copyFileSync,cpSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {root,json,digest} from '../../tests/support.mjs'
const [release='final',id='move-'+Date.now()]=process.argv.slice(2)
for(const value of [release,id])assert.match(value,/^[a-z0-9-]+$/)
const out=join(root,'standalone/evidence/'+id+'.json')
const ledger=json(join(root,'standalone/evidence/release-'+release+'/release.json'))
assert(ledger.passed)
writeFileSync(out,'',{flag:'wx'})
const tmp=mkdtempSync(join(root,'.work/move-')),data=join(tmp,'data')
mkdirSync(data)
chmodSync(data,0o777)
const cli=(...args)=>execFileSync('docker',args,{encoding:'utf8',timeout:90000,stdio:['pipe','pipe','pipe']}).trim()
const client='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const flags=['--read-only','--user','65532:65532','--cap-drop=ALL','--security-opt=no-new-privileges']
const remote=String.raw`
import assert from 'node:assert/strict'
const [phase,one,two]=process.argv.slice(1)
async function get(cookie,save,path='/api/records'){
  const response=await fetch('http://127.0.0.1:8080'+path,{
    ...(save?{method:'POST',body:JSON.stringify({slug:save,saved:true})}:{}),
    headers:{'content-type':'application/json',...cookie?{cookie}:{}},signal:AbortSignal.timeout(5000)})
  assert.equal(response.status,200)
  return response
}
const users=[one,two]
const slugs=['blue-hour','melt-index']
for (let i=0;i<2;i++){
  if(phase==='0'){
    const response=await get(null,slugs[i])
    users[i]=response.headers.get('set-cookie').split(';')[0]
    assert.deepEqual((await response.json()).picks,[slugs[i]])
  }
  assert.match(users[i],/^runout=[a-f0-9]{48}$/)
  const expected=[slugs[i]]
  if (phase==='2'&&i===0)expected.push('after-rain')
  const read=async()=>assert.deepEqual((await(await get(users[i])).json()).picks.sort(),expected.slice().sort())
  await read()
  if(phase==='1'&&i===0){
    expected.push('after-rain')
    await (await get(users[i],'after-rain')).text()
    await read()
  }
  const main=(await(await get(users[i],null,'/saved')).text()).split('</main>')[0]
  assert(main.includes('data-save="'+slugs[i]+'"'))
  assert(!main.includes('data-save="'+slugs[1-i]+'"'))
  assert.equal(main.includes('data-save="after-rain"'),expected.includes('after-rain'))
}
assert.notEqual(users[0],users[1])
assert.deepEqual((await(await get()).json()).picks,[])
console.log(JSON.stringify(users))
`
const record={started:new Date(),release,source:digest(import.meta.filename),steps:[],passed:false}
let users=[]
try {
  for(const [n,target] of ['linux-arm64','linux-x64','linux-arm64'].entries()){
    const platform=target==='linux-x64'?'linux/amd64':'linux/arm64'
    const exe=['/bin/record-shop','/opt/Shop Ω/records at home','/opt/Changed twice/アプリ'][n]
    const cwd=['/start','/other','/third'][n]
    const file=join(root,'standalone/artifacts',release,target,'record-shop')
    const sha256=digest(file)
    assert.equal(ledger.builds.find(row=>row.name==='record-shop'&&row.target===target).sha256,sha256)
    const stage=join(tmp,String(n))
    mkdirSync(stage)
    copyFileSync(file,join(stage,'app'))
    assert.equal(digest(join(stage,'app')),sha256)
    cpSync(join(root,'.work/standalone',target,'runtime'),join(stage,'runtime'),{recursive:true})
    writeFileSync(join(stage,'Dockerfile'),['FROM scratch','COPY runtime/ /',
      'COPY --chmod=0555 '+JSON.stringify(['app',exe]),'WORKDIR /data','WORKDIR '+cwd,
      'USER 65532:65532','ENTRYPOINT '+JSON.stringify([exe,'--host','127.0.0.1','--port','8080']),''].join('\n'))
    const tag='bless-move-'+randomUUID()
    const image=cli('build','--platform',platform,'--network=none','-q','-t',tag,stage)
    const step={target,platform,sha256,exe,cwd,image}
    record.steps.push(step)
    let container
    try{
      container=cli('run','--platform',platform,'--network','none','-d',...flags,
        '--mount','type=bind,src='+data+',target=/data','-e','BLESS_SHOP_DB=/data/new/records.sqlite',tag)
      for(let i=0;!cli('logs',container).includes('READY 8080');i++){
        assert(i<60,'Application did not start')
        await wait(80)
      }
      const facts=JSON.parse(cli('inspect',container))[0]
      assert.equal(facts.Path,exe)
      assert.equal(facts.Config.WorkingDir,cwd)
      assert.equal(facts.HostConfig.NetworkMode,'none')
      assert.equal(facts.HostConfig.ReadonlyRootfs,true)
      assert.deepEqual(facts.Mounts.map(x=>x.Destination),['/data'])
      assert.equal(cli('top',container,'-eo','pid,comm').split('\n').length,2)
      const current=JSON.parse(cli('run','--rm','--pull=never',...flags,'--network','container:'+container,
        client,'node','--input-type=module','-e',remote,String(n),...users))
      if(n)assert.deepEqual(current,users)
      users=current
      cli('stop','-t','6',container)
      assert.equal(cli('inspect','-f','{{.State.ExitCode}}',container),'0')
      assert.equal(cli('diff',container),'')
      step.files=readdirSync(data,{recursive:true}).sort()
      assert(step.files.includes('new/records.sqlite'))
      assert(step.files.every(f=>/^new(?:\/records\.sqlite(?:-wal|-shm)?)?$/.test(f)))
      Object.assign(step,{sessions:2,guestEmpty:true,savedHTML:true,picks:n?[2,1]:[1,1],exit:0})
      console.log(target,exe,'passed')
    }finally{
      if(container){cli('stop','-t','5',container);cli('rm',container)}
      cli('image','rm',tag)
    }
  }
  record.passed=true
}finally{
  record.ended=new Date()
  writeFileSync(out,JSON.stringify(record,null,2)+'\n')
  if(record.passed)rmSync(tmp,{recursive:true,force:true})
  else console.error('Retained test data in',tmp)
}
