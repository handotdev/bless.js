// The development and compatibility listener speaks to the Node renderer.
// Build it separately. The standalone executable does not use this adapter.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {join} from 'node:path'
import {setHostId} from './host-id.mjs'
import {bloodVersion, macCompiler as compiler} from '../../native/toolchain.mjs'
import {here,root,area,evidence,targets,stamp,make,label,print,text,json,hash,save,copy,recording,
  replay,replace,file,digest} from './shared.mjs'

const scripts=['check.mjs','static-check.mjs','backlog-check.mjs']
const stage=(run,t)=>join(area,'listeners',label(run),t)
export const listener=(run,t)=>join(stage(run,t),'out/listener')
export const proof=(run,t)=>join(evidence,'listeners',label(run),t+'.json')
const clean={HOME:join(root,'.work/blood/home'),BLOOD_CALLS:'0',BLOOD_CPU:'generic',LANG:'en_US.UTF-8',
  MACOSX_DEPLOYMENT_TARGET:'15.0',PATH:'/usr/bin:/bin:/usr/sbin:/sbin'}
const compile=(cwd,bin,...args)=>execFileSync(bin,args,{cwd,env:clean,timeout:240000,encoding:'utf8',maxBuffer:8<<20}).trim()
function local(test){
  const {run,target,work,record}=test
  make(join(work,'out'))
  const exec=(...args)=>compile(work,...args)
  const tests=[['check'],['lint'],['test','--release']].map(args=>({args,data:exec(compiler,...args).replaceAll(root,'.')}))
  // The SDK includes three listeners. Optimize those for size and link the
  // whole program. Standalone V8 hosts have their own speed-oriented build.
  const options=['--opt','z','--lto','full']
  exec(compiler,'build','bless.main',...options,'-o','out/listener')
  exec('strip','-S','-x','out/listener')
  const uuid=setHostId(listener(run,target))
  exec('codesign','--force','--timestamp=none','-s','-','--identifier','org.vessel.listener','out/listener')
  exec('codesign','--verify','--strict','out/listener')
  const libs=exec('otool','-L','out/listener').split('\n').slice(1).map(s=>s.trim())
  assert(libs.every(f=>/^\/(usr\/lib|System\/Library)\//.test(f)))
  const system=exec('sw_vers','-productVersion')
  const checks=scripts.map(name=>JSON.parse(exec(process.execPath,record('native/'+name),listener(run,target))))
  return {system,libs,uuid,tests,checks,options,compiler:exec('clang','--version').split('\n')[0]}
}
function linux(test){
  const {work,target,record}=test
  const host=target==='linux-arm64'?'aarch64':'x86_64'
  const platform=target==='linux-arm64'?'linux/arm64':'linux/amd64'
  const context=make(join(work,'context')),ir=join(context,'ir')
  const triple=host+'-unknown-linux-gnu'
  compile(work,compiler,'build','bless.main','--target',triple,'--emit','ir','-o','context/ir')
  const files=readdirSync(ir).filter(f=>f.endsWith('.ll')).sort()
  assert(files.length>0)
  const sums=[...files,'MANIFEST.txt'].map(name=>digest(join(ir,name))+'  '+name+'\n').join('')
  save(join(ir,'SHA256SUMS'),sums)
  for(const f of scripts)copy(record('native/'+f),join(context,f))
  copy(record(join(here,'link-listener.sh')),join(context,'link.sh'))
  const template=text(record('standalone/native/Dockerfile'))
  const base=template.slice(template.indexOf('FROM node:'),template.indexOf('RUN apt-get update && apt-get install -y --no-install-recommends cmake'))
  assert(base.startsWith('FROM node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e AS compiler'))
  const dockerfile=base+'WORKDIR /build\nCOPY . ./\nRUN --network=none sh link.sh '+triple+'\nFROM scratch\nCOPY --from=compiler /out/ /\n'
  save(join(context,'Dockerfile'),dockerfile)
  const output=join(work,'out')
  execFileSync('docker',['build','--platform',platform,'--progress=plain','--output','type=local,dest='+output,context],
    {stdio:'inherit',timeout:720000})
  const line=name=>text(join(output,name+'.txt')).trim()
  const libs=line('libs').split('\n').filter(s=>s.includes('(NEEDED)')).map(s=>s.match(/\[(.+?)\]/)[1])
  assert(libs.includes('libc.so.6')&&libs.every(f=>/^(lib[cm]|libgcc_s|ld-linux-[a-z0-9_-]+)\.so\.\d+$/.test(f)))
  return {triple,platform,system:line('system'),compiler:line('compiler').split('\n')[0],
    recipe:hash(dockerfile),libs,checks:['dynamic','static','backlog'].map(f=>JSON.parse(line(f))),ir:hash(sums)}
}
export function buildListener(run,target){
  assert(targets.includes(target))
  const started=stamp()
  const work=make(stage(run,target))
  const {source,log:record}=recording()
  for(const f of [compiler,'native/blood.version','native/toolchain.mjs',import.meta.filename,join(here,'shared.mjs'),join(here,'host-id.mjs')])record(f)
  copy(record('native/package.blood'),join(work,'package.blood'))
  for(const name of readdirSync(join(root,'native/src')).filter(n=>n.endsWith('.blood')).sort()){
    let s=text(record('native/src/'+name))
    if(name==='server.blood'){
      s=replace(s,'Usage: bless-native','Usage: vessel-native')
      s=replace(s,'std.sys.Env.var("BLESS_PARENT") ?? "0"',
        'std.sys.Env.var("VESSEL_PARENT") ?? (std.sys.Env.var("BLESS_PARENT") ?? "0")')
    }
    save(join(work,'src',name),s)
  }
  const args={run,target,work,record}
  const data=target==='darwin-arm64'?local(args):linux(args)
  const bin=listener(run,target),bytes=readFileSync(bin)
  assert(!bytes.includes(root)&&!bytes.includes('/Users/han/'))
  assert(bytes.includes('vessel-native'))
  const receipt={run,target,blood:bloodVersion,started,ended:stamp(),source,data,output:file(bin)}
  save(proof(run,target),print(receipt))
  return receipt
}
export function verifyListener(run,target,exe=listener(run,target)){
  const r=json(proof(run,target))
  assert(r.run===run&&r.target===target)
  assert.equal(r.blood,bloodVersion)
  assert.equal(digest(exe),r.output.sha256)
  assert(statSync(exe).mode&0o111)
  const [wire,assets,pressure]=r.data.checks
  assert(wire.calls>250&&wire.cancelled>=1)
  assert(assets.directStatic&&assets.renderer==='absent'&&assets.gzip&&assets.revalidation&&assets.ranges&&
    assets.busyPort===1&&assets.orphanExit===0)
  assert(pressure.filled>0&&pressure.expiryMs>=450&&pressure.expiryMs<3000)
  assert(pressure.writes===48&&pressure.cancelled&&pressure.pipelined&&pressure.direct)
  replay(r.source)
  return r
}
if(process.argv[1]===import.meta.filename){
  const [run,platform,check]=process.argv.slice(2)
  for(const t of platform==='all'?targets:[platform]){
    if(check!=='--check')buildListener(run,t)
    const r=verifyListener(run,t)
    console.log('listener',t,r.output.sha256,r.output.bytes)
  }
}
