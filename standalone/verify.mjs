// Verify the current packed release in a new evidence directory. The alpha
// release in ../artifacts has its own identity and verification command.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,relative,resolve} from 'node:path'
import {parseArgs} from 'node:util'

const {values:{label,release,only,linux,help}}=parseArgs({options:{
  label:{type:'string',default:'check-'+Date.now()},release:{type:'string',default:'final'},
  only:{type:'string'},linux:{type:'boolean'},help:{type:'boolean'}
}})
if (help) {
  console.log('npm run verify:standalone -- [--label NAME] [--release final] [--linux] [--only source,local,linux-arm64,linux-x64]')
  process.exit(0)
}
const sections=only?only.split(','):['source','local',...(linux?['linux-arm64','linux-x64']:[])]
assert(sections.every(s=>['source','local','linux-arm64','linux-x64'].includes(s)))
for(const key of [label,release])assert(/^[a-zA-Z0-9-]+$/.test(key))
const root=resolve(import.meta.dirname,'..')
const local=process.platform+'-'+process.arch
const at=join('standalone/artifacts',release)
const dir=join('standalone/evidence','verify-'+label)
const packages='standalone/artifacts/packages'
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const json=f=>JSON.parse(readFileSync(f))
process.chdir(root)
mkdirSync(dir)
const record={started:new Date(),local,node:process.version,release,command:process.argv.slice(2),
  sections,sources:{},executables:{},checks:[],passed:false}
const save=()=>writeFileSync(join(dir,'verification.json'),JSON.stringify(record,null,2)+'\n')
const report=name=>join(dir,name+'.json')
const log=(id,args,cli=process.execPath)=>{
  const t=performance.now()
  const row={id,started:new Date(),command:[cli===process.execPath?'node':cli,...args]}
  if (args[0]?.endsWith('.mjs'))record.sources[args[0]]=hash(args[0])
  record.checks.push(row); save()
  console.log('•',id)
  const r=spawnSync(cli,args,{cwd:root,encoding:'utf8',timeout:480000,maxBuffer:32*1024*1024,env:{
    ...process.env,BLESS_EVIDENCE_ROOT:join(root,dir,'existing'),npm_config_offline:'true',npm_config_userconfig:'/dev/null',
    npm_config_cache:join(root,'.work/npm'),npm_config_update_notifier:'false',NO_COLOR:'1'}})
  const text=(r.stdout+'\n'+r.stderr).replaceAll(root,'<repo>')
  row.log=id+'.txt'
  writeFileSync(join(dir,row.log),text)
  Object.assign(row,{ms:Math.round(performance.now()-t),code:r.status,signal:r.signal,logSha256:hash(join(dir,row.log))})
  save()
  if(r.status!==0)console.error(text.slice(-2300))
  assert.ifError(r.error)
  assert.equal(r.status,0,'Failed '+id)
  if (['unit','standalone','harness'].includes(id)) {
    assert.match(text,/^# skipped 0$/m)
    row.tests=Number(text.match(/^# pass (\d+)/m)[1])
  }
  if(existsSync(report(id)))assert.notEqual(json(report(id)).passed,false,id)
}
try {
  const note='standalone/evidence/release-'+release+'/release.json'
  const details=json(note),manifest=json(join(packages,'manifest.json'))
  record.sources[note]=hash(note)
  assert(details.passed)
  for(const kind of ['framework','generator']) {
    const pkg=manifest[kind],digest=hash(join(packages,pkg.file))
    assert.equal(pkg.sha256,digest)
    assert.equal(details[kind],digest)
    record[kind]=digest
  }
  const sums=readFileSync(join(at,'SHA256SUMS'),'utf8').trim().split('\n')
  assert.equal(sums.length,details.apps.length*details.targets.length)
  for(const target of details.targets)for(const app of details.apps) {
    const name=target+'/'+app
    const digest=hash(join(at,name))
    const matches=details.builds.filter(b=>b.target===target && b.name===app)
    assert(matches.length && matches.every(b=>b.sha256===digest))
    assert(sums.includes(digest+'  '+name))
    record.executables[name]=digest
  }
  if(sections.includes('source')) {
    log('unit',['test'],'npm')
    log('harness',['--test','bench/harness.test.mjs'])
    log('standalone',['run','test:standalone'],'npm')
    log('packed',['tools/packed.mjs','--standalone'])
  }
  if(sections.includes('local')) {
    const exe=name=>join(at,local,name)
    const run=(id,script,name,...args)=>log(id,['standalone/tests/'+script+'.mjs','--binary='+exe(name),'--out='+report(id),...args])
    run('hello','browser','dynamic-hello','--hello')
    run('greetings','browser','greetings-full')
    run('shop','shop','record-shop')
    for(const a of ['starter','docs','landing'])if(details.apps.includes(a))run(a,'extras',a,'--app='+a)
    for(const test of ['https','cache','lifecycle','budget','transport'])run(test,test,'stress')
    for(const test of ['integrity','parallel'])log(test,['standalone/tests/'+test+'.mjs',exe('record-shop'),report(test)])
    if(local==='darwin-arm64')log('sandbox',['standalone/container/mac.mjs','--binary='+exe('record-shop'),
      '--workers=8','--out='+report('sandbox')])
  }
  for(const target of sections.filter(s=>s.startsWith('linux-'))) {
    const bin=app=>join(at,target,app)
    const isolate=(name,app,...flags)=>{
      const id=target+'-'+name
      log(id,['standalone/container/isolate.mjs','--target='+target,'--app='+app,'--binary='+bin(app),'--out='+report(id),...flags])
      const result=json(report(id))
      assert(result.passed && result.binarySha256===record.executables[target+'/'+app])
    }
    for(const app of details.apps)isolate(app,app,...app==='stress'?['--workers=4']:[])
    isolate('pool','greetings-full','--workers=8')
    isolate('syscalls','record-shop','--workers=8','--observe')
    const id=target+'-failures'
    log(id,['standalone/container/failures.mjs',target,bin('record-shop'),report(id)])
  }
  for(const [name,digest] of Object.entries(record.executables))assert.equal(hash(join(at,name)),digest)
  record.passed=true
  console.log('Passed',record.checks.length,'groups ·',dir)
} catch(error) {
  record.failure=error.message.replaceAll(root,'<repo>').slice(0,400)
  throw error
} finally {record.finished=new Date();save()}
