// Cold host rebuilds. Each run starts with source and verified release
// archives only. The compiler Docker image and OS packages may be cached.
import assert from 'node:assert/strict'
import {bloodVersion} from '../../native/toolchain.mjs'
import {execFileSync,spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {constants,cpSync,existsSync,mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {cpus,release} from 'node:os'
import {join,relative,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {gzipSync} from 'node:zlib'
const {values:v}=parseArgs({options:{
  label:{type:'string'},targets:{type:'string',default:process.platform+'-'+process.arch},
  install:{type:'boolean'},keep:{type:'boolean'},compare:{type:'string'}
}})
const targets=v.targets.split(',')
const local=process.platform+'-'+process.arch
for(const item of [v.label,...(v.compare?[v.compare]:[])])assert(item && /^[a-z0-9-]+$/.test(item),'Choose --label for the new build')
assert(targets.every(t=>t===local||['linux-arm64','linux-x64'].includes(t)))
const root=resolve(import.meta.dirname,'../..')
const output=join(root,'standalone/evidence/native',v.label)
const hash=data=>createHash('sha256').update(data).digest('hex')
const sha=file=>hash(readFileSync(file))
const prior=v.compare?JSON.parse(readFileSync(join(output,'..',v.compare,'build.json'))):null
const work=join(root,'.work/standalone')
mkdirSync(work,{recursive:true})
mkdirSync(resolve(output,'..'),{recursive:true})
mkdirSync(output)
const build=mkdtempSync(join(work,'cold-'+v.label+'-'))
const report={started:new Date(),local,os:release(),cpu:cpus()[0].model,command:process.argv.slice(2),archive:{},source:{},builds:{},passed:false}
const save=()=>writeFileSync(join(output,'build.json'),JSON.stringify(report,null,2)+'\n')
const copy=(a,b)=>cpSync(a,b,{recursive:true,mode:constants.COPYFILE_FICLONE})
const txt=(cmd,...args)=>execFileSync(cmd,args,{encoding:'utf8',cwd:build}).trim()
function run(target,args) {
  console.log(new Date().toISOString(),target,'start')
  const t=performance.now()
  const result=spawnSync(join(build,args[0]),args.slice(1),{
    cwd:build,timeout:1200000,maxBuffer:64*1024*1024,encoding:'utf8',
    env:{PATH:process.env.PATH,LANG:'en_US.UTF-8',HOME:join(build,'.work/blood/home'),
      DOCKER_CONFIG:process.env.DOCKER_CONFIG,BLESS_REBUILD:basenameForCache(build)}
  })
  const seconds=Math.round((performance.now()-t)/10)/100
  const log=(result.stdout+'\n'+result.stderr).replaceAll(build,'<clean>').replaceAll(root,'<repo>')
  writeFileSync(join(output,target+'.txt.gz'),gzipSync(log))
  const facts=report.builds[target]={args,seconds,exit:result.status,logSha256:hash(log)}
  save()
  if(result.status!==0)console.error(log.slice(-2200))
  assert.ifError(result.error)
  assert.equal(result.status,0,'Compiler command failed for '+target)
  console.log(target,seconds,'seconds')
  return facts
}
function basenameForCache(dir){return 'rebuild-'+hash(dir).slice(0,16)}
function files(dir) {
  return readdirSync(dir,{recursive:true,withFileTypes:true}).filter(e=>e.isFile()).map(e=>join(e.parentPath,e.name)).sort()
}
function recordMac(target,dir) {
  const file=join(dir,'bless')
  const lib=join(build,'.work/standalone/host/lib')
  const members=files(lib).filter(p=>p.endsWith('.a')).map(p=>relative(lib,p)+'\n'+txt('ar','t',p)).join('\n')
  const libs=txt('otool','-L',file).replaceAll(file,'bless')
  const info=txt('vtool','-show-build',file).replaceAll(file,'bless')
  const symbols=txt('nm','-u',file)
  const outputs={members,libs,info,symbols,clang:txt('clang','--version')}
  for(const [name,value] of Object.entries(outputs))writeFileSync(join(output,target,name+'.txt'),value+'\n')
  assert(!/libnode|node_modules|javascriptcore|libv8|libuv\.|libbun/i.test([members,libs,symbols].join('\n')))
}
try {
  for(const item of ['native/setup.sh','native/blood.version','native/src','native/notices','standalone/engine','standalone/native'])copy(join(root,item),join(build,item))
  for(const file of files(build))report.source[relative(build,file)]=sha(file)
  mkdirSync(join(build,'.work/blood/home'),{recursive:true})
  for(const path of ['.work/blood','.work/standalone/download']) {
    const src=join(root,path)
    if(!existsSync(src)) continue
    for(const name of readdirSync(src)) {
      if(!/\.(tar\.gz|tar\.bz2|zip|whl)$/.test(name))continue
      if(path==='.work/blood' && !name.startsWith('blood-'+bloodVersion+'-'))continue
      const file=join(path,name)
      copy(join(root,file),join(build,file))
      report.archive[file]=sha(join(build,file))
    }
  }
  save()
  for (const target of targets) {
    const localMac=target==='darwin-arm64'
    const folder=join(output,target)
    const dir=join(build,'packages/blessjs/bin/standalone',target)
    const facts=run(target,localMac?['standalone/native/build.sh']:['standalone/native/linux.sh',target.slice(6)])
    mkdirSync(folder)
    const descriptor=JSON.parse(readFileSync(join(dir,'host.json')))
    assert.equal(descriptor.target,target)
    assert.equal(descriptor.blood,bloodVersion)
    assert.equal(sha(join(dir,'bless')),descriptor.sha256)
    facts.host=descriptor
    facts.bytes=statSync(join(dir,'bless')).size
    facts.licenses=sha(join(dir,'licenses.txt'))
    if(localMac) {
      recordMac(target,dir)
      run(target+'-tests',['standalone/native/build.sh','--check'])
    } else {
      const linux=join(build,'.work/standalone',target)
      copy(join(linux,'evidence'),folder)
      const live=readFileSync(join(folder,'runtime.ldd'),'utf8')
      const linked=readFileSync(join(folder,'link.txt'),'utf8')
      const dyn=readFileSync(join(folder,'dynamic.txt'),'utf8')
      assert(!/libnode|node_modules|javascriptcore|libv8|libuv\.|libbun/i.test([live,linked,dyn].join('\n')))
      facts.runtime=Object.fromEntries(files(join(linux,'runtime')).map(f=>[relative(join(linux,'runtime'),f),sha(f)]))
    }
    if(prior) {
      const a=prior.builds[target]
      facts.matches={binary:descriptor.sha256===a.host.sha256,licenses:facts.licenses===a.licenses,
        runtime:JSON.stringify(facts.runtime)===JSON.stringify(a.runtime)}
    }
    save()
  }
  if (prior) {
    assert.deepEqual(report.source,prior.source)
    assert.deepEqual(report.archive,prior.archive)
    for(const t of targets)assert(Object.values(report.builds[t].matches).every(Boolean),'Independent host bytes differ on '+t)
  }
  if (v.install) for (const target of targets) {
    const dist=join('packages/blessjs/bin/standalone',target)
    copy(join(build,dist),join(root,dist))
    if(target.startsWith('linux-')) {
      for(const part of ['evidence','runtime','audit','host']) {
        copy(join(build,'.work/standalone',target,part),join(work,target,part))
      }
    }
  }
  report.passed=true
} finally {
  report.ended=new Date()
  save()
  if(report.passed && !v.keep)rmSync(build,{force:true,recursive:true})
  else console.log('Preserved build',build)
}
