// Compare host candidates with one signed application payload. The same
// application is assembled for all of them. Verify identity again offline.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {root,make,label,digest,hash} from '../vessel/shared.mjs'
import {receipt} from '../vessel/native.mjs'
import {evidence} from './collect.mjs'
import {area,json} from './setup.mjs'
import {appName} from './vessel.mjs'
import {resources,exercise,score,report} from './trials.mjs'
import {extract,switchHost} from './io.mjs'

function policy(mode,arms){
  assert.equal(new Set(arms).size,arms.length)
  for(const id of arms)assert.match(id,/^[a-z]+$/)
  const ssr=['ssr',32],json=['json',32],single=['ssr',1],file=['static',32],large=['wave',32]
  const [rounds,samples,warmup,coldRounds,idleMs,lanes]={
    check:[2,1024,384,1,150,[ssr,json,single,file,large]],
    screen:[4,4096,1024,0,300,[ssr,json,single,file,large]],
    calls:[12,10000,2048,0,500,[ssr,json,single]],
    wire:[12,10000,2048,0,500,[file,large,ssr,json]],
    static:[12,10000,1024,0,400,[['static',1],file,large]],
    app:[12,10000,2048,2,500,[ssr,json,single,file,large]]
  }[mode]
  return {mode,pages:100,arms,drivers:4,rounds,lanes,samples,warmup,coldRounds,idleMs}
}
const target='darwin-arm64'
async function prepare({data,base}){
  const home=join(base,'home'),apps={}
  const input=join(area,data.app,appName,'dist',appName)
  const app=extract(input)
  data.original=digest(input)
  data.payload=hash(app.data)
  data.hosts={}
  for(const id of data.test.arms){
    const dir=make(join(base,id)),exe=join(dir,id)
    apps[id]={id,exe,dir,home}
    const info=switchHost(data.session+'-'+id,app,exe)
    data.hosts[id]=info
    assert.equal(info.manifest,data.hosts[data.test.arms[0]].manifest)
    assert.equal(info.data,data.payload)
  }
  return apps
}
export function audit(tag){
  const r=json(join(evidence(tag),'run.json'))
  const {arms,mode}=r.test
  const test=policy(mode,arms)
  const summary=score(tag,test,id=>({id,exe:id}),arms.at(-1))
  assert.equal(new Set(Object.values(r.hosts).map(x=>x.sha256)).size,arms.length)
  for(const id of arms){
    const h=r.hosts[id],p=receipt(r.session+'-'+id,target),meta=json(p)
    assert.equal(meta.variant,id)
    assert.equal(h.run,meta.run)
    assert.equal(h.receipt,digest(p))
    assert.equal(h.template,meta.info.sha256)
    assert.equal(h.data,r.payload)
    for(const k of ['payload','manifest'])assert.equal(h[k],r.hosts[arms[0]][k])
  }
  return {...summary,session:r.session,app:r.app,original:r.original,payload:r.payload,hosts:r.hosts}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode,session,variants,source='vsmoke-01']=process.argv.slice(2)
  if(!mode.startsWith('--')){
    const ctx=resources(tag,policy(mode,variants.split(',')),import.meta.filename)
    for(const item of ['frameworks/io.mjs','vessel/executable.mjs']){
      const key='standalone/'+item
      ctx.data.source[key]=digest(join(root,key))
    }
    ctx.data.session=label(session)
    ctx.data.app=label(source)
    await exercise(ctx,prepare)
  }
  report(audit(tag),mode==='--check')
}
