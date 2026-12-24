// Stage only public lock-selected inputs. Build a fresh store and the
// comparison apps under /tmp with no network, checkout or writable mount.
import assert from 'node:assert/strict'
import {execFileSync,spawn} from 'node:child_process'
import {once} from 'node:events'
import {chmodSync,mkdirSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {createInterface} from 'node:readline'
import {image,inputs,isolated,platform,toolchain} from '../frameworks/linux-inputs.mjs'
import {saveRecord} from '../frameworks/collect.mjs'
import {framework,orderOfArms} from '../frameworks/storefront.mjs'
import {digest,files,hash,json,label,make,print,replace,root,save,stamp,text,copy} from '../vessel/shared.mjs'
import {evidence,releasePath} from './release.mjs'

const target='linux-arm64'
const work=join(root,'.work/p0/stores')
const app=json(join(evidence,'apps.json')).apps['record-shop']
const folder=toolchain.archive.slice(0,-7)
const script='cd /tmp && tar -xzf /input/'+toolchain.archive+
  ' && export LD_LIBRARY_PATH=/tmp/'+folder+'/lib && cp /input/libatomic.so.1 "$LD_LIBRARY_PATH"/'+
  ' && export PATH=/tmp/'+folder+'/bin:/usr/bin:/bin && exec node /input/standalone/production/store-linux-client.mjs'
export const command=mount=>['run','--rm','--init','--pull=never','--platform',platform,'--network','none',
  '--read-only','--tmpfs','/tmp:rw,exec,nosuid,nodev,size=4294967296,mode=1777',
  '--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','512','--user','65532:65532',
  '--mount','type=bind,source='+mount+',target=/input,readonly',image,'sh','-ec',script]

// Reuse the project generator and production commands unchanged except
// for the explicit import of their Linux toolchain and paths.
export function storeSources(dest){
  const entries=['standalone/bench/shop-traffic.mjs','standalone/vessel/shared.mjs',
    ...['store-linux-client','store-requests','store-linux-tools'].map(f=>'standalone/production/'+f+'.mjs'),
    ...['setup','projects','server','storefront','store-traffic'].map(f=>'standalone/frameworks/'+f+'.mjs'),
    ...Object.keys(app.source.rows).filter(f=>/^(app\/|lib\/|public\/|tsconfig\.json$)/.test(f)).map(f=>'examples/shop/'+f)]
  const source={},adapted={}
  for(const f of [...entries,'standalone/production/store-linux.mjs','standalone/frameworks/linux-inputs.mjs',
      'standalone/frameworks/collect.mjs'])source[f]=digest(join(root,f))
  for(const f of entries){
    const input=join(root,f)
    if(['standalone/frameworks/server.mjs','standalone/frameworks/projects.mjs'].includes(f)){
      const data=replace(text(input),"from './setup.mjs'","from '../production/store-linux-tools.mjs'")
      adapted[f]=hash(data)
      if(dest)save(join(dest,f),data)
    }else if(dest)copy(input,join(dest,f))
  }
  return {source,adapted}
}

function receive(record,out,line){
  const {type,data}=JSON.parse(line)
  if(type==='machine'){
    assert(!record.machine)
    record.machine=data
    console.log(data.os,data.arch,data.driver,data.cores,'cores')
  }else if(type==='control'){
    const {control,log}=data
    assert(framework(control.id)&&!record.controls[control.id])
    assert.equal(digest(save(join(out,control.id+'.txt'),log)),control.build.log)
    record.controls[control.id]=control
    console.log('Built',control.id)
  }else if(type==='prepared'){
    assert.equal(data.binary,app.outputs[target].sha256)
    assert.equal(data.inputs,app.source.sha256)
    Object.assign(record,{inputs:data.inputs,binary:data.binary,checks:data.checks,warmed:data.warmed})
    console.log('Verified release binary and private sessions on every server')
  }else if(type==='block'){
    const {row,raw}=data
    assert(record.config.arms.includes(row.id)&&record.config.clients.includes(row.clients))
    assert(Number.isSafeInteger(row.index)&&row.index>=0&&row.index<record.config.rounds)
    const file=['samples',row.index,row.id,row.clients].join('-')+'.json.gz'
    assert.equal(row.file,file)
    assert.equal(digest(save(join(out,file),Buffer.from(raw,'base64'))),row.sample)
    record.blocks.push(row)
    console.log(row.index+1,row.id,row.clients,Math.round(row.rate),'requests/s',row.traffic.completion.p95,'ms p95')
  }else if(type==='server'){
    record.servers.push(data)
    saveRecord(out,record)
  }else if(type==='passed'){
    assert(!record.ended)
    record.ended=data.ended
  }else assert.fail('Unknown measurement')
}

async function run(tag,mode,pack){
  assert(['test','study'].includes(mode))
  const release=json(releasePath)
  const out=make(join(work,label(tag)))
  const docker=execFileSync('docker',['info','--format','{{.OSType}}/{{.Architecture}} {{.NCPU}} {{.MemTotal}}'],{encoding:'utf8'}).trim()
  assert.match(docker,/^linux\/(arm64|aarch64) /)
  const config={arms:[...orderOfArms,'vessel8'],clients:[1,32],rounds:mode==='study'?14:1,
    samples:mode==='study'?10240:640,warmup:640}
  const r={tag,mode,target,version:release.version,manifest:release.manifest,docker,started:stamp(),
    image,platform,toolchain,command:command('<input>'),config,controls:{},servers:[],blocks:[],passed:false}
  mkdirSync(isolated,{recursive:true})
  const dir=mkdtempSync(join(isolated,'shop-'))
  let child
  try{
    const {identity}=await inputs(label(pack),dir)
    const releasePack=json(join(import.meta.dirname,'packages/manifest.json'))
    assert.equal(identity.generator,releasePack.generator.sha256)
    assert.equal(identity.archive,releasePack.framework.sha256)
    Object.assign(r,{identity},storeSources(dir))
    const request={identity,config,toolchain,source:app.source,binary:app.outputs[target].sha256}
    r.request=digest(save(join(dir,'request.json'),print(request)))
    chmodSync(dir,0o755)
    for(const f of files(dir))chmodSync(join(dir,f),0o644)
    saveRecord(out,r)
    child=spawn('docker',command(dir),{stdio:['ignore','pipe','inherit']})
    const closed=once(child,'close')
    for await(const line of createInterface({input:child.stdout}))receive(r,out,line)
    const [code,signal]=await closed
    assert.deepEqual([code,signal],[0,null])
    assert(r.ended&&r.checks&&r.machine)
    assert.equal(r.servers.length,config.arms.length*config.rounds)
    assert.equal(r.blocks.length,r.servers.length*2)
    r.passed=true
  }finally{
    if(child&&child.exitCode===null&&child.signalCode===null)child.kill('SIGTERM')
    saveRecord(out,r)
    rmSync(dir,{recursive:true,force:true})
  }
}
if(import.meta.filename===process.argv[1])await run(process.argv[2],process.argv[3]??'test',process.argv[4]??json(releasePath).pack)
