// Exercise the archive a developer actually receives, outside any workspace.
// Builds are independent of the checkout after source and dependencies arrive.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { parseArgs } from 'node:util'
import { gzipSync } from 'node:zlib'
import { traceApp } from './tests/explain.mjs'
import { prepare as prepareStress } from './tests/stress.mjs'
import { inspectPayload } from './tests/payload.mjs'

const root=resolve(import.meta.dirname,'..')
const local=process.platform+'-'+process.arch
const {values}=parseArgs({options:{
  label:{type:'string'},apps:{type:'string'},targets:{type:'string'},landing:{type:'string'},
  repeat:{type:'boolean'},keep:{type:'boolean'},trace:{type:'boolean'},confirm:{type:'boolean'}
}})
const {label}=values
assert(label && /^[a-z0-9-]+$/.test(label),'Choose a new --label for the output directory')
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const hash=file=>sha(readFileSync(file))
const json=file=>JSON.parse(readFileSync(file,'utf8'))
const save=(file,obj)=>writeFileSync(file,JSON.stringify(obj,null,2)+'\n')
const packages=join(root,'standalone/artifacts/packages')
const inventory=json(join(packages,'manifest.json'))
for(const pkg of [inventory.framework,inventory.generator]) assert.equal(hash(join(packages,pkg.file)),pkg.sha256)
const all=['starter','dynamic-hello','greetings-full','record-shop','docs','stress']
if(values.landing) all.push('landing')
const apps=values.apps?.split(',')??all
const hosts=inventory.hosts.map(h=>h.target)
const targets=values.targets?.split(',')??[local]
assert(apps.every(a=>all.includes(a)) && new Set(apps).size===apps.length)
assert(targets.every(a=>hosts.includes(a)) && new Set(targets).size===targets.length)
const output=join(root,'standalone/artifacts',label)
if(values.confirm) assert(existsSync(join(output,'SHA256SUMS')),'No saved artifacts to confirm')
else mkdirSync(output)
const evidence=join(root,'standalone/evidence','release-'+label)
mkdirSync(evidence)
const base=realpathSync(process.env.BLESS_ISOLATION_ROOT??(process.platform==='darwin'?'/private/tmp':tmpdir()))
const tree=mkdtempSync(join(base,'bless-release-'))
for(let d=tree;;d=dirname(d)) {
  assert(!existsSync(join(d,'node_modules')),'Parent dependency tree at '+d)
  if(dirname(d)===d)break
}
const home=join(tree,'home')
mkdirSync(home)
const canary='build-only-'+randomUUID()
const env={PATH:process.env.PATH,LANG:'en_US.UTF-8',HOME:home,
  npm_config_cache:join(root,'.work/npm'),npm_config_update_notifier:'false',npm_config_offline:'true',
  npm_config_userconfig:'/dev/null',npm_config_workspaces:'false',npm_config_audit:'false',
  BLESS_SHOP_DB:join(home,canary),BLESS_TEST_ORACLE:canary,BLESS_SECRET:canary}
const run=(dir,cmd,...args)=>execFileSync(cmd,args,{cwd:dir,env,encoding:'utf8',timeout:180000,maxBuffer:8*1024*1024})
const evidenceFile=join(evidence,'release.json')
const release={started:new Date(),node:process.version,npm:run(home,'npm','--version').trim(),
  command:process.argv.slice(2).map(a=>a.startsWith('--landing=')?'--landing=<site>':a),
  generator:inventory.generator.sha256,framework:inventory.framework.sha256,hosts:inventory.hosts,apps,targets,builds:[]}
const clock=()=>performance.now()
const elapsed=start=>Math.round(clock()-start)
function inputs(dir) {
  const files=[]
  const walk=path=>{
    const actual=join(dir,path)
    if(!existsSync(actual))return
    const stat=lstatSync(actual)
    assert(!stat.isSymbolicLink(),path)
    if(stat.isFile())files.push([path,hash(actual)])
    else for(const child of readdirSync(actual).sort()) walk(join(path,child))
  }
  for(const part of ['app','public','lib','package.json','tsconfig.json','package-lock.json'])walk(part)
  return {count:files.length,sha256:sha(JSON.stringify(files))}
}
function fixture(name,dir) {
  const built=join(tree,'source-'+name)
  if(['dynamic-hello','greetings-full'].includes(name)) {
    if(!existsSync(built))run(root,process.execPath,'standalone/tests/browser.mjs','--prepare='+built,...name==='dynamic-hello'?['--hello']:[])
  } else if(name==='stress' && !existsSync(built)) prepareStress(built)
  const source=name==='landing'?resolve(values.landing):name==='docs'?join(root,'examples/docs'):
    name==='record-shop'?join(root,'examples/shop'):built
  if(name==='starter')return
  for(const part of ['app','lib','public','tsconfig.json']) {
    const dest=join(dir,part)
    rmSync(dest,{recursive:true,force:true})
    const path=join(source,part)
    if(existsSync(path))cpSync(path,dest,{recursive:true})
  }
  if(name==='greetings-full') {
    const pkg=json(join(dir,'package.json'))
    const lock=json(join(dir,'package-lock.json'))
    for(const [dep,version] of Object.entries({jsesc:'3.1.0',ms:'2.1.3'})) {
      assert.equal(json(join(dir,'node_modules',dep,'package.json')).version,version)
      pkg.dependencies[dep]=lock.packages[''].dependencies[dep]=version
    }
    save(join(dir,'package.json'),pkg)
    save(join(dir,'package-lock.json'),lock)
  }
}
function explain(dir,route) {
  return JSON.parse(run(dir,process.execPath,'node_modules/blessjs/bin/bless.mjs','explain',route,'--json'))
}
try {
  for(let pass=1;pass<=(values.repeat?2:1);pass++)for(const name of apps) {
    const project=join(tree,pass===1?'No parent packages':'Different path Ω with spaces',name)
    mkdirSync(dirname(project),{recursive:true})
    const begin=clock()
    run(root,process.execPath,'tools/create.mjs','--standalone',project,'--offline')
    const installMs=elapsed(begin)
    assert.equal(hash(join(project,'vendor/blessjs.tgz')),inventory.framework.sha256)
    assert(realpathSync(join(project,'node_modules/blessjs')).startsWith(project+'/'))
    fixture(name,project)
    const source=inputs(project)
    for(const target of targets) {
      const start=clock()
      const stdout=run(project,'npm','run','build','--','--standalone',...target===local?[]:['--target',target])
      const wallMs=elapsed(start)
      const report=json(join(project,'.bless/build/standalone.json'))
      assert.equal(report.target,target)
      assert(stdout.includes('· '+report.routes+(report.routes===1?' route':' routes')+' ·'))
      assert.equal(report.output,'dist/'+name)
      assert(stdout.includes('./'+report.output) && stdout.includes(target))
      assert.deepEqual(readdirSync(join(project,'dist')),[name])
      const built=join(project,report.output)
      const bytes=readFileSync(built)
      assert.equal(sha(bytes),report.sha256)
      assert.equal(report.hostSha256,inventory.hosts.find(h=>h.target===target).sha256)
      assert.equal(report.bytes,bytes.length)
      assert((lstatSync(built).mode&0o111)!==0)
      for(const secret of [root,tree,home,canary,'sourceMappingURL=data:application/json;base64,']) {
        assert(!bytes.includes(secret),'Private build input found in '+name)
        assert(!JSON.stringify(report).includes(secret),'Report includes a build path')
      }
      if(name==='record-shop')assert(stdout.includes('BLESS_SHOP_DB'))
      const payloadChecks=inspectPayload(bytes,name,join(project,'.bless/build'),canary)
      const result={name,pass,target,source,installMs,wallMs,buildMs:report.totalMs,bytes:report.bytes,
        payloadChecks,
        compressed:gzipSync(bytes).length,sha256:report.sha256,host:report.hostSha256,payload:report.payload,
        hostBytes:report.hostBytes,sizes:report.sizes,routes:report.routes,files:report.files}
      release.builds.push(result)
      save(evidenceFile,release)
      if(pass===1) {
        const dest=join(output,target)
        if(values.confirm) {
          assert(readFileSync(join(dest,name)).equals(bytes),'Existing artifact differs from clean install')
          assert((lstatSync(join(dest,name)).mode&0o111)!==0)
        } else {
          mkdirSync(dest,{recursive:true})
          cpSync(built,join(dest,name))
        }
        save(join(evidence,target+'-'+name+'.json'),report)
        if(target===local) {
          const info=JSON.parse(run(home,built,'--inspect'))
          assert.equal(info.target,target)
          assert.deepEqual(info.sizes,report.sizes)
          const route=['dynamic-hello','greetings-full'].includes(name)?'/hello/Visitor':'/'
          const fact=explain(project,route)
          assert.equal(fact.observed,null)
          assert.equal(fact.build.executable.sha256,report.sha256)
          save(join(evidence,name+'-explain.json'),fact)
          if(values.trace && ['dynamic-hello','record-shop'].includes(name)) {
            const trace=await traceApp(project,built,report)
            save(join(evidence,name+'-trace.json'),trace)
          }
        }
      } else {
        const first=release.builds.find(b=>b.name===name && b.target===target)
        assert.deepEqual(first.source,source)
        assert.equal(result.sha256,first.sha256,'Non-reproducible '+name+' '+target)
      }
      console.log('pass',pass,target,name,report.bytes,'bytes',report.sha256.slice(0,16),wallMs+' ms')
    }
    if(!values.keep)rmSync(project,{recursive:true,force:true})
  }
  const sums=release.builds.filter(b=>b.pass===1).map(b=>b.sha256+'  '+b.target+'/'+b.name).sort().join('\n')+'\n'
  if(values.confirm)assert.equal(readFileSync(join(output,'SHA256SUMS'),'utf8'),sums)
  else writeFileSync(join(output,'SHA256SUMS'),sums)
  release.passed=true
} finally {
  release.ended=new Date()
  save(evidenceFile,release)
  if(values.keep)console.log('Build workspace',tree)
  else rmSync(tree,{recursive:true,force:true})
}
