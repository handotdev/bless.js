// A catalog with dynamic parents and children. A late literal separates
// departments. Every file returns its own ID and the incoming parameters
// so that a wrong match produces the wrong record and track order.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {hash,print,save,files,digest,replace,text,json} from '../../vessel/shared.mjs'
import {generateVessel,buildVessel,inventoryVessel} from '../../frameworks/vessel.mjs'
import {extract,switchHost} from '../../frameworks/io.mjs'
import {layout} from '../../frameworks/collect.mjs'
import {sets,pages} from './traffic.mjs'

export function catalog(template){
  const body=replace(template.replaceAll('from "../../','from "../../../../'),'LoadContext<"slug">','LoadContext<"region" | "slug">')
  return Array.from({length:sets},(_,i)=>{
    const key='r'+String(i+1).padStart(4,'0')
    const pattern='/sets/[region]/'+key+'/[slug]'
    const code=replace(body,'readRecord(params.slug)','readRecord(params.region+"-'+key+'-"+params.slug)')
    return {pattern,file:pattern.slice(1)+'/page.tsx',sha256:hash(code),code}
  })
}
export function build({data:r,base,out}){
  const apps=layout(base)
  const {dir,home,exe}=apps.vessel
  r.project=generateVessel('local',base,3)
  const src=join(dir,'app')
  const template=text(join(src,'records/[slug]/page.tsx'))
  const additions=catalog(template)
  for(const f of additions)save(join(src,f.file),f.code)
  r.additions=hash(print(additions.map(({pattern,file,sha256})=>({pattern,file,sha256}))))
  r.inputDigest=hash(print(files(src).map(f=>[f,digest(join(src,f))])))
  r.build=buildVessel(dir,home,join(out,'build.txt'))
  r.inventory=inventoryVessel(dir)
  assert.equal(r.inventory.routes,pages+1)
  const manifest=json(join(dir,'.vessel/build/manifest.json'))
  const table=manifest.routes.filter(p=>p.kind==='page'&&p.pattern.includes('[')).map(p=>p.pattern)
  assert.equal(table.length,pages-1)
  const routes=table.filter(x=>x.startsWith('/sets/'))
  assert.deepEqual([...routes].sort(),additions.map(f=>f.pattern))
  r.patterns=table.length
  r.order=hash(print(table))
  const second=join(base,'indexed')
  const input=extract(exe)
  r.payload=hash(input.data)
  r.indexed=switchHost(r.host,input,second)
  assert.equal(r.payload,r.indexed.data)
  apps.indexed={...apps.vessel,id:'indexed',exe:second}
  apps.blood={...apps.node,id:'blood'}
  return apps
}
