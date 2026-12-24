// Rebuild the application artifacts from the supplied native hosts and the
// npm inputs. Compare the resulting files to the binaries tested on users'
// execution paths, then replay the receipts without keeping build caches.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {artifacts,digest,evidence,files,here,json,label,print,recording,replay,root,save,stamp,work} from './shared.mjs'
import {proof,published,review} from './release.mjs'
import {report} from './pack.mjs'
import {abi} from './abi.mjs'

const file=tag=>join(evidence,'rebuilds',label(tag)+'.json')
const archives=tag=>label(tag+'-archives')
const apps=tag=>label(tag+'-apps')
const packages=join(artifacts,'packages')
const commands=tag=>[
  ['npm','test'],
  ['npm','run','pack:vessel','--',archives(tag)],
  ['node','standalone/vessel/release.mjs',apps(tag),archives(tag),'all','all','2'],
  ['node','standalone/vessel/release.mjs',apps(tag),'--check'],
  ['node','standalone/vessel/abi.mjs',apps(tag)],
  ['node','standalone/examples/drizzle/pack.mjs','--rebuild'],
  ['node','standalone/examples/drizzle/standalone.mjs','--rebuild']
]
function sources(){
  const {source,log}=recording()
  for(const name of ['package.json','package-lock.json','tools/restore.mjs','tests/support.mjs',
    'standalone/examples/drizzle/pack.mjs','standalone/examples/drizzle/standalone.mjs',
    'standalone/artifacts/drizzle/SHA256SUMS','standalone/artifacts/vessel/SHA256SUMS',
    'standalone/evidence/vessel/examples/drizzle-binaries.json','standalone/evidence/vessel/examples/drizzle-pack.json'])log(name)
  for(const name of readdirSync(join(root,'tests')).filter(n=>n.endsWith('.test.mjs')))log('tests/'+name)
  for(const name of ['clean-rebuild','shared','repack','abi','release','pack'])log(join(here,name+'.mjs'))
  return source
}
function collect(tag){
  const pack=archives(tag),run=apps(tag)
  const packed=join(evidence,'repacks',pack+'.json'),config=json(packed)
  assert.equal(config.run,pack)
  assert(config.passed&&config.from==='local'&&config.original===published().pack)
  assert.equal(config.driver,digest(join(here,'repack.mjs')))
  assert.equal(config.initial,digest(report(config.original)))
  assert.equal(config.repack,digest(report(pack)))
  assert.deepEqual(Object.keys(config.match).sort(),files(packages))
  for(const [name,hash] of Object.entries(config.match))assert.equal(hash,digest(join(packages,name)))
  const rebuilt=review(run,artifacts,packages,true)
  assert.equal(rebuilt.pack,pack)
  assert.equal(rebuilt.checksums,digest(join(artifacts,'SHA256SUMS')))
  const original=json(join(proof(published().tag),'release.json'))
  const signature=r=>r.builds.map(({pass,name,target,bytes,sha256,inputs})=>({pass,name,target,bytes,sha256,inputs}))
  assert.deepEqual(signature(rebuilt),signature(original))
  const abiFile=join(proof(run),'abi.json')
  const machine=json(abiFile)
  assert.equal(machine.tag,run)
  assert.equal(machine.release,digest(join(proof(run),'release.json')))
  assert.equal(machine.driver,digest(join(here,'abi.mjs')))
  assert.deepEqual(machine.machines,abi().machines)
  return {packages:config.match,archives:digest(packed),checksum:rebuilt.checksums,abi:digest(abiFile),
    release:machine.release,builds:rebuilt.builds.length,appCount:rebuilt.apps.length,targets:rebuilt.targets}
}
function run(tag){
  assert(!existsSync(file(tag))&&!existsSync(report(archives(tag)))&&!existsSync(proof(apps(tag))),'Use an unused run name')
  const before=existsSync(join(root,'.work'))?readdirSync(join(root,'.work')).sort():[]
  const receipt={tag,started:stamp(),node:process.version,before,source:sources(),git:existsSync(join(root,'.git')),
    nativeBuildCache:existsSync(work),runs:[],passed:false}
  try{
    const env={PATH:process.env.PATH,HOME:process.env.HOME,LANG:'en_US.UTF-8',CI:'1',
      npm_config_cache:join(root,'.work/npm'),npm_config_userconfig:'/dev/null',
      npm_config_offline:'true',npm_config_update_notifier:'false'}
    for(const [tool,...args] of commands(tag)){
      console.log(tool,...args)
      const start=stamp()
      const output=execFileSync(tool==='node'?process.execPath:tool,args,{cwd:root,env,
        timeout:1200000,maxBuffer:16*1024*1024,encoding:'utf8',stdio:['ignore','pipe','inherit']})
      const step={argv:[tool,...args],start,end:stamp()}
      if(tool==='npm'&&args[0]==='test'){
        const number=key=>Number(output.match(new RegExp('^# '+key+' ([0-9]+)','m'))[1])
        step.tests=Object.fromEntries(['tests','pass','fail','skipped','cancelled'].map(key=>[key,number(key)]))
        assert(step.tests.tests>0&&step.tests.tests===step.tests.pass)
        console.log(step.tests)
      }else console.log(output.trim().split('\n').slice(-1)[0])
      receipt.runs.push(step)
    }
    receipt.result=collect(tag)
    receipt.passed=true
  }finally{
    receipt.ended=stamp()
    save(file(tag),print(receipt))
  }
}
export function audit(tag){
  const r=json(file(tag))
  assert(r.tag===tag&&r.passed&&r.ended>r.started)
  assert.deepEqual(r.source,sources())
  replay(r.source)
  assert.deepEqual(r.runs.map(s=>s.argv),commands(tag))
  const t=r.runs[0].tests
  assert(t.tests>0&&t.pass===t.tests&&t.fail===0&&t.skipped===0&&t.cancelled===0)
  for(const [i,s] of r.runs.entries())assert(s.start>=(i?r.runs[i-1].end:r.started)&&s.start<=s.end&&s.end<=r.ended)
  assert.deepEqual(r.result,collect(tag))
  const fresh=!r.git&&!r.nativeBuildCache&&r.before.every(dir=>dir==='npm')
  return {tag,receipt:digest(file(tag)),fresh,tests:t.pass,builds:r.result.builds,sha256:r.result.checksum}
}
if(process.argv[1]===import.meta.filename){
  const [tag,arg]=process.argv.slice(2)
  if(arg==='--run')run(tag)
  else assert(['--check','--check-fresh'].includes(arg),'Use a run name and --run, --check or --check-fresh')
  const result=audit(tag)
  if(arg==='--check-fresh')assert(result.fresh,'An isolated workspace without Git and build caches is required for this check')
  console.log(result)
}
