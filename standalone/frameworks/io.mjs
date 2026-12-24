// Switch only the runtime template, holding the entire embedded application
// byte-for-byte constant. Both independent changes get their own control.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {crc32} from 'node:zlib'
import {stamp,hash,make,label,root,digest,path,replay} from '../vessel/shared.mjs'
import {runtime,receipt,verifyHost} from '../vessel/native.mjs'
import {assemble} from '../vessel/executable.mjs'
import {evidence,measure,provenance,saveRecord} from './collect.mjs'
import {auditTiming} from './replay.mjs'
import {area,encode,json} from './setup.mjs'

const target='darwin-arm64'
export function extract(exe){
  const bytes=readFileSync(exe)
  const at=bytes.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(at>0)
  assert.equal(bytes.readUInt32LE(at+24),1)
  const start=Number(bytes.readBigUInt64LE(at+32)),len=Number(bytes.readBigUInt64LE(at+40))
  const count=bytes.readUInt32LE(at+28)
  assert(count>=4&&start>=at+52&&len>0&&start+len<=bytes.length)
  const data=bytes.subarray(start,start+len)
  assert.equal(bytes.readUInt32LE(at+48),crc32(data))
  return {count,data}
}
export function switchHost(run,app,exe){
  const {info}=verifyHost(run,target)
  const result=assemble(join(runtime(run,target),'vessel'),exe,app,true,info)
  const {count,data}=extract(exe)
  assert.equal(count,app.count)
  assert(app.data.equals(data))
  const manifest=JSON.parse(execFileSync(exe,['--inspect'],{encoding:'utf8',env:{PATH:''}}))
  assert.equal(manifest.framework,'Vessel')
  return {...result,manifest:hash(JSON.stringify(manifest)),data:hash(data),run,
    receipt:digest(receipt(run,target)),template:info.sha256}
}
// Blood's Mach-O build UUID can depend on the absolute build directory.
// Compare every unsigned byte including the application, except that UUID.
function codeHash(file){
  execFileSync('/usr/bin/codesign',['--verify','--strict',file],{stdio:'pipe'})
  const bytes=readFileSync(file)
  assert.equal(bytes.readUInt32LE(),0xfeedfacf)
  let bound,uuid
  for(let pos=32;pos<32+bytes.readUInt32LE(20);){
    const size=bytes.readUInt32LE(pos+4)
    assert(size>=8)
    if(bytes.readUInt32LE(pos)===0x1b){assert.equal(size,24);uuid=pos+8}
    if(bytes.readUInt32LE(pos)===0x1d)bound=bytes.readUInt32LE(pos+8)
    pos+=size
  }
  assert(uuid&&bound>uuid+16&&bound<bytes.length)
  bytes.fill(0,uuid,uuid+16)
  return hash(bytes.subarray(0,bound))
}
function design(short){
  return {arms:['base','headers','values','fast'],rounds:short?2:12,samples:short?512:10000,
    warmup:short?192:1024,idleMs:short?200:500,coldRounds:short?1:2,pages:100,
    lanes:[['ssr',1],['ssr',32],['json',32]]}
}
export async function collect(tag,session,source,short){
  const base=make(join(area,label(tag))),home=join(base,'home')
  const out=make(evidence(tag))
  mkdirSync(join(out,'samples'))
  const original=join(area,label(source),'listening-room/dist/listening-room')
  const data={tag,session,app:source,original:digest(original),started:stamp(),test:design(short),
    ...provenance(),hosts:{},checks:[],browser:[],processes:[],http:[],power:[],passed:false}
  for(const name of [path(import.meta.filename),'standalone/vessel/executable.mjs'])data.source[name]=digest(join(root,name))
  const save=()=>saveRecord(out,data)
  try{
    save()
    const apps={},body=extract(original)
    for(const id of data.test.arms){
      const dir=make(join(base,id)),exe=join(dir,id)
      apps[id]={id,exe,dir,home}
      const r=switchHost(label(session)+'-'+id,body,exe)
      data.hosts[id]=r
      if(id==='base'){
        data.originalUnsigned=codeHash(original)
        r.unsigned=codeHash(exe)
        assert.equal(r.unsigned,data.originalUnsigned)
      }
      assert.equal(r.manifest,data.hosts.base.manifest)
      save()
    }
    await measure(apps,data,out,base,save)
    data.passed=true
  }catch(error){
    data.failure=error.stack.replaceAll(root,'.').slice(0,2400)
    throw error
  }finally{data.ended=stamp();save()}
}
export function audit(tag){
  const out=evidence(tag),f=join(out,'run.json'),r=json(f)
  assert(r.passed&&r.tag===tag&&r.ended>r.started)
  replay(r.source)
  assert.deepEqual(r.test,design(r.test.rounds===2))
  assert.match(r.original,/^[0-9a-f]{64}$/)
  assert.match(r.originalUnsigned,/^[0-9a-f]{64}$/)
  assert.equal(r.originalUnsigned,r.hosts.base.unsigned)
  assert.equal(new Set(Object.values(r.hosts).map(h=>h.sha256)).size,r.test.arms.length)
  for(const id of r.test.arms){
    const h=r.hosts[id],p=receipt(r.session+'-'+id,target),meta=json(p)
    assert.equal(meta.variant,id)
    assert.equal(h.run,meta.run)
    assert.equal(h.receipt,digest(p))
    assert.equal(h.template,meta.info.sha256)
    for(const k of ['data','payload','manifest'])assert.equal(h[k],r.hosts.base[k])
  }
  const commands=(id,argv,port)=>{
    const p=argv.at(-1)
    assert.deepEqual(argv,['./'+id,'--host','127.0.0.1','--port',p])
    assert(+p>0&&+p<65536)
    if(port)assert.equal(+p,port)
  }
  return {tag,run:digest(f),started:r.started,ended:r.ended,test:r.test,machine:r.machine,hosts:r.hosts,
    ...auditTiming(r,out,{commands,candidate:'fast'})}
}
if(process.argv[1]===import.meta.filename){
  const [tag,session,source,mode]=process.argv.slice(2)
  if(!session?.startsWith('--'))await collect(tag,session,source,mode==='short')
  const summary=audit(tag),out=join(evidence(tag),'summary.json')
  if(session!=='--check')writeFileSync(out,encode(summary))
  assert.deepEqual(json(out),JSON.parse(encode(summary)))
  console.log(tag,summary.requests,summary.errors,summary.coldLoads)
  console.table(summary.rows.map(r=>({id:r.arm,work:r.workload,c:r.clients,rate:r.rate.median,
    p95:r.full.p95.median,cpu:r.cpu.median,rss:r.rss.median})))
}
