// Next Pages Router is a closer comparison for traditional React SSR than
// App Router alone. Measure it in its own schedule against the identical
// Vessel executable. Keep the old third-party "next" response policy.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {renameSync} from 'node:fs'
import {common} from '../../bench/fixture.mjs'
import {digest,make,path,json,print,files,copy,save,stamp,text,replay,hash} from '../vessel/shared.mjs'
import {appName,generateVessel,buildVessel,inventoryVessel} from './vessel.mjs'
import {generateControl,buildControl,inventory} from './projects.mjs'
import {resources,report} from './trials.mjs'
import {evidence,measure} from './collect.mjs'
import {auditTiming} from './replay.mjs'

function policy(mode){
  const [rounds,samples,warmup,coldRounds,idleMs]={
    smoke:[1,128,64,1,200],screen:[4,1024,192,2,500],study:[12,10000,512,12,1000]
  }[mode]
  return {mode,rounds,samples,warmup,coldRounds,idleMs,pages:100,arms:['vessel','next'],
    lanes:[['ssr',1],['ssr',32],['json',32],['static',32]]}
}
const cache=`import { readRecord } from './catalog.server'
const entries = new Map<string, { until: number, data: ReturnType<typeof readRecord> }>()
export function readCached(slug: string) {
  const value = entries.get(slug)
  const now = Date.now()
  if (value && value.until > now) return value.data
  if (entries.size >= 512) entries.delete(entries.keys().next().value!)
  const data = readRecord(slug)
  entries.set(slug, { until: now + 60000, data })
  return data
}
`
export function generate(dir,count){
  const control=generateControl('next',dir,count)
  const app=join(dir,'app'),removed=join(dir,'../unused-app-router-template')
  renameSync(app,removed)
  for(const file of ['style.css','catalog.server.ts','view.tsx'])copy(join(removed,file),join(app,file))
  assert.equal(text(join(app,'catalog.server.ts')),common('catalog.server.ts'))
  assert.equal(text(join(app,'style.css')),common('style.css'))
  save(join(app,'cache.server.ts'),cache)
  save(join(dir,'pages/_app.tsx'),`import type { AppProps } from 'next/app'
import '../app/style.css'
export default function App({ Component, pageProps }: AppProps) {
  return <><header>Frequency FM</header><Component {...pageProps} /></>
}
`)
  const modules=[]
  const page=(file,slug,cached=false)=>{
    const prefix=file.includes('/')?'../../app/':'../app/'
    const fn=cached?'readCached':'readRecord'
    const server=cached?'cache.server':'catalog.server'
    const arg=slug?JSON.stringify(slug):'params!.slug'
    // Each page owns its own component. Re-exporting a single View as
    // every page keeps a previous page's search and counter during the
    // client transition, unlike the other frameworks' separate routes.
    save(join(dir,'pages',file+'.tsx'),`import type { GetServerSidePropsContext } from 'next'
import View from '${prefix}view'
import { ${fn} } from '${prefix}${server}'

export async function getServerSideProps({ params }: GetServerSidePropsContext<{slug:string}>) {
  return { props: { data: await ${fn}(${arg}) } }
}
export default function Page({ data }: { data: Awaited<ReturnType<typeof ${fn}>> }) {
  return <View data={data} />
}
`)
    modules.push(file==='index'?'/':'/'+file)
  }
  page('index','index')
  page('records/[slug]')
  page('archive/[slug]',undefined,true)
  for(let i=1;i<=count-3;i++){
    const slug='r'+String(i).padStart(4,'0')
    page('sets/'+slug,slug)
  }
  const api=common('route.ts')
  assert(api.includes('return Response.json('))
  const adapted="import type { NextApiRequest, NextApiResponse } from 'next'\n"+api
    .replace('export function GET()', 'export default function pulse(req: NextApiRequest, res: NextApiResponse)')
    .replace('return Response.json(', 'return res.status(200).json(')
  save(join(dir,'pages/api/pulse.ts'),adapted)
  const paths=['pages','app','public'].flatMap(folder=>files(join(dir,folder)).map(f=>folder+'/'+f))
  const inputs=Object.fromEntries(paths.map(f=>[f,digest(join(dir,f))]))
  return {...control,router:'Pages Router',inputs,modules,
    source:{pages:count,api:1,sha256:hash(print(inputs))}}
}

async function collect(tag,pack,mode){
  const ctx=resources(tag,policy(mode),import.meta.filename)
  const {data:r,base,out,save:record}=ctx
  r.pack=pack
  const next=join(base,'next'),dir=join(base,appName)
  const home=make(join(base,'home'))
  try{
    const pages=r.test.pages
    r.apps={vessel:generateVessel(pack,base,pages),next:generate(next,pages)}
    r.apps.vessel.public=Object.fromEntries(['poster.svg','wave.svg'].map(f=>[f,digest(join(dir,'public',f))]))
    record()
    r.builds={vessel:buildVessel(dir,home,join(out,'vessel.txt')),
      next:buildControl('next',next,home,join(out,'next.txt'))}
    r.executable=inventoryVessel(dir)
    r.next=inventory(next,'next')
    r.routes=json(join(next,'.next/server/pages-manifest.json'))
    r.prerender=Object.keys(json(join(next,'.next/prerender-manifest.json')).routes)
    r.apps.next.config=digest(join(next,'next.config.mjs'))
    record()
    const apps={vessel:{id:'vessel',dir,home,exe:join(dir,'dist',appName)},next:{id:'next',dir:next,home}}
    await measure(apps,r,out,base,record)
    r.passed=true
  }catch(e){
    r.failure=e.stack.replaceAll(base,'<work>').slice(-2000)
    throw e
  }finally{r.ended=stamp();record()}
}
export function audit(tag){
  const out=evidence(tag),file=join(out,'run.json'),r=json(file)
  assert(r.passed&&r.tag===tag)
  replay(r.source)
  const {test,apps,executable}=r
  assert.deepEqual(policy(test.mode),test)
  assert.equal(apps.next.router,'Pages Router')
  assert.equal(apps.next.versions.next,'16.5.3')
  assert.equal(apps.next.versions.react,apps.vessel.versions.react)
  assert.equal(apps.next.modules.length,test.pages)
  assert.equal(executable.routes,test.pages+1)
  assert.equal(executable.sha256,r.builds.vessel.executable.sha256)
  assert.equal(r.builds.vessel.executable.host,apps.vessel.pinned)
  assert.equal(apps.next.source.sha256,hash(print(apps.next.inputs)))
  for(const file of ['style.css','catalog.server.ts'])assert.equal(apps.next.inputs['app/'+file],hash(common(file)))
  for(const file of ['poster.svg','wave.svg'])assert.equal(apps.next.inputs['public/'+file],apps.vessel.public[file])
  for(const file of ['style.css','catalog.server.ts'])assert.equal(apps.vessel.inputs[file],apps.next.inputs['app/'+file])
  for(const route of [...apps.next.modules,'/api/pulse']){
    assert.equal(typeof r.routes[route],'string',route)
    assert(!r.prerender.includes(route))
  }
  for(const id of test.arms){
    assert.equal(digest(join(out,id+'.txt')),r.builds[id].log)
    assert.equal(apps[id].edit,r.builds[id].view)
    assert.equal(r.builds[id].phase,'clean')
  }
  const stats=auditTiming(r,out)
  return {tag,run:digest(file),test,router:apps.next.router,versions:{next:apps.next.versions,vessel:apps.vessel.versions},
    machine:r.machine,started:r.started,ended:r.ended,pack:r.pack,archive:apps.vessel.archive,executable,next:r.next,
    chrome:r.chrome,power:[...new Set(r.power.map(p=>p.source))],...stats}
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack='local',mode='smoke']=process.argv.slice(2)
  if(!pack.startsWith('--'))await collect(tag,pack,mode)
  report(audit(tag),pack==='--check')
}
