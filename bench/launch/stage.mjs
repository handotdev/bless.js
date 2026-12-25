// Stage only pinned public inputs. The measurement container has no network.
import {readFileSync as read,writeFileSync as write,mkdirSync,copyFileSync,existsSync,constants, readdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve,join,dirname} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {generate,common,root} from '../fixture.mjs'
import {application} from '../../standalone/frameworks/fixture.mjs'
const [target,area,cache,packages]=process.argv.slice(2)
assert(target && area && cache && packages, 'usage: node bench/launch/stage.mjs output framework-cache npm-cache tarballs [--fetch]')
const dest=resolve(target), fetchOK=process.argv.includes('--fetch')
const hash=(b,alg='sha256')=>createHash(alg).update(b).digest('hex')
const output=(path,body)=>{mkdirSync(dirname(path),{recursive:true});write(path,body)}
const cp=(from,to)=>{mkdirSync(dirname(to),{recursive:true});copyFileSync(from,to,constants.COPYFILE_FICLONE)}
const check=(bytes,key)=>assert.equal(hash(bytes,'sha512'),key)
const packageName='create-vessel-app-0.2.0-alpha.5.tgz'
const generatorKey=Buffer.from('B5UsFHGy8DfK3U6tr+56INHnX84mpzBkYxUXCidUUig31m9kLQWMFG5kR5VWgWW3HfWMFjjVkEVSVYBS0fwf6Q==','base64').toString('hex')
const tgz=join(packages,'create-vessel-app.tgz')
async function download(url,key,to){
  assert(fetchOK,'Missing pinned input '+url+' (add --fetch)')
  assert.match(url,/^https:\/\/registry\.npmjs\.org\/[^?#\\]+\.tgz$/)
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(120000)})
  assert.equal(res.status,200)
  const data=Buffer.from(await res.arrayBuffer()); check(data,key);output(to,data)
}
if(!existsSync(tgz))await download('https://registry.npmjs.org/create-vessel-app/-/'+packageName,generatorKey,tgz)
check(read(tgz),generatorKey)
const appFile=entry=>execFileSync('tar',['-xOf',tgz,'package/'+entry])
const linux=join(area,'linux-arm64')
for(const [src,sha,out] of [
 ['node-v26.15.1-linux-arm64.tar.gz','445cbe20f8dd106dabd470c81bcb0f7758684dac81dc2b68dffcb8af6de927b5','node.tgz'],
 ['atomic/libatomic.so.1','c90c21008853899dfa102eeaa43b703c2bf41553dd56b13aac6da2803d5884b7','libatomic.so.1']]){
  const file=join(linux,src);assert.equal(hash(read(file)),sha);cp(file,join(dest,out))
}
const files=new Map()
function linuxArm(p){
  return [['os','linux'],['cpu','arm64'],['libc','glibc']].every(([k,v])=>{
    const list=p[k]
    return !list || (!list.includes('!'+v) && (list.includes(v)||list.every(n=>n.startsWith('!'))))
  })
}
function lock(dir,bytes){
  const {packages}=JSON.parse(bytes)
  output(join(dir,'package-lock.json'),bytes)
  for(const [name,p] of Object.entries(packages)){
    if(!name||!linuxArm(p))continue
    assert.match(p.integrity,/^sha512-/)
    files.set(Buffer.from(p.integrity.slice(7),'base64').toString('hex'),p.resolved)
  }
}
const paths=['bench/http.mjs','bench/fixture.mjs','bench/launch/worker.mjs','bench/launch/build.sh']
for(const file of readdirSync(join(root,'bench/shared')))paths.push('bench/shared/'+file)
for(const file of paths)cp(join(root,file),join(dest,file))
for(const id of ['vessel','next','pages','start','router']){
  const dir=join(dest,'apps',id)
  assert(!existsSync(dir),'Use an empty staging directory')
  mkdirSync(dir,{recursive:true})
  if(id==='vessel'){
    const pkg=JSON.parse(appFile('template/package.json'))
    assert.equal(pkg.dependencies['vessel-react'],'0.2.0-alpha.5')
    const sdk={"id":"vessel-react","version":"0.2.0-alpha.6","integrity":"sha512-fR0BmOukohNEDTE7wbkqXzwks569g0EVV7ka4TXv0nI7ivf7tctOH+D68apfc0DiJiXPOCj1/DBPWlbdUT+u0A==","url":"https://registry.npmjs.org/vessel-react/-/vessel-react-0.2.0-alpha.6.tgz"}
    pkg.dependencies[sdk.id]=sdk.version
    pkg.name='listening-room'
    const data=JSON.parse(appFile('runtime/starter-lock.json'))
    data.name=data.packages[''].name=pkg.name
    data.packages[''].dependencies[sdk.id]=sdk.version
    Object.assign(data.packages['node_modules/'+sdk.id],{version:sdk.version,resolved:sdk.url,integrity:sdk.integrity})
    lock(dir,JSON.stringify(data))
    output(join(dir,'package.json'),JSON.stringify(pkg))
    cp(join(root,'bench/bless/tsconfig.json'),join(dir,'tsconfig.json'))
    generate('bless',100,dir)
    for(const file of readdirSync(join(dir,'app'),{recursive:true}).filter(f=>f.endsWith('.tsx'))){
      const path=join(dir,'app',file)
      write(path,read(path,'utf8').replaceAll('"blessjs"','"vessel-react"'))
    }
  }else if(id==='next'||id==='pages'){
    for(const f of ['package.json','tsconfig.json','next.config.mjs'])cp(join(root,'bench/next',f),join(dir,f))
    lock(dir,read(join(root,'bench/next/package-lock.json')))
    if(id==='next')generate('next',100,dir)
    else {
      // Same shared View and loader as App Router, getServerSideProps per page.
      for(const f of ['style.css','view.tsx','catalog.server.ts'])cp(join(dest,'apps/next/app',f),join(dir,'app',f))
      for(const f of ['poster.svg','wave.svg'])cp(join(dest,'apps/next/public',f),join(dir,'public',f))
      const put=(file,src)=>output(join(dir,'pages',file),src)
      put('_app.tsx',`import type { AppProps } from 'next/app'
import '../app/style.css'
export default function App({ Component, pageProps }: AppProps) {
 return <><header>Frequency FM</header><Component {...pageProps} /></>
}`)
      for(let n=0;n<100;n++){
        const slug=n===0?'index':n<=2?null:'r'+String(n-2).padStart(4,'0')
        const file=['index','records/[slug]','archive/[slug]'][n]||'sets/'+slug
        const base=n?'../../app/':'../app/'
        put(file+'.tsx',`import type { GetServerSidePropsContext } from 'next'
import View from '${base}view'
import { readRecord } from '${base}catalog.server'
export async function getServerSideProps({params}:GetServerSidePropsContext<{slug:string}>) {
 return {props:{data:await readRecord(${slug?JSON.stringify(slug):'params!.slug'})}}
}
export default function Page({data}:{data:Awaited<ReturnType<typeof readRecord>>}) {return <View data={data}/>}
`)
      }
      put('api/pulse.ts',"import type { NextApiRequest, NextApiResponse } from 'next'\n"+common('route.ts')
        .replace('export function GET()','export default function pulse(req:NextApiRequest,res:NextApiResponse)')
        .replace('return Response.json(', 'return res.status(200).json('))
    }
  }else{
    application(id,100,dir)
    lock(dir,read(join(root,'standalone/frameworks/locks',id+'.json')))
    if(id==='router')cp(join(root,'standalone/frameworks/router-node.mjs'),join(dir,'router-node.mjs'))
  }
}
const missing=[]
for(const [key,url] of files){
  const rel=join('_cacache/content-v2/sha512',key.slice(0,2),key.slice(2,4),key.slice(4))
  const sources=[cache,join(root,'.work/npm'),join(process.env.HOME,'.npm'),join(area,'npm'),join(linux,'npm')].map(d=>join(d,rel))
  if(url.endsWith('/vessel-react-0.2.0-alpha.6.tgz'))sources.unshift(join(packages,'vessel-react.tgz'))
  const from=sources.find(existsSync),to=join(dest,'cache',rel)
  if(from){check(read(from),key);cp(from,to)}
  else if(fetchOK)await download(url,key,to)
  else missing.push(url)
}
assert.deepEqual(missing,[])
console.log('Verified Linux ARM64 packages:',files.size)
