// Port the checked-in record shop to each control. Preserve the actual JSX,
// SQL, save protocol and browser state. Only the entry points change.
import assert from 'node:assert/strict'
import {readFileSync,renameSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {root,hash,digest,save,path,text,json,print,replace,files} from '../vessel/shared.mjs'
import {generateControl,buildControl,inventory} from './projects.mjs'
import {lock} from './setup.mjs'

const original=join(root,'examples/shop')
export const framework=id=>({next:'next',pages:'next','router-node':'router',start:'start'})[id]
export const pages=[
  {name:'home',folder:'',field:'{ request }: { request: Pick<Request, "url"> }'},
  {name:'record',folder:'records/[slug]/',field:'{ params }: { params: { slug: string } }'},
  {name:'saved',folder:'saved/',field:'{ request, headers }: { request: Request, headers: Headers }'}
]
const prefix=folder=>folder?'../'.repeat(folder.split('/').length-1):'./'
const client='"use client"\n'
const props='type Props = React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }\n'
function links(id){
  const f=framework(id)
  if(f==='next')return 'export { default as Link } from "next/link"\n'
  if(f==='router')return `import { Link as RouteLink } from "react-router"
${props}
export function Link({href, ...props}:Props) {
  return <RouteLink to={href} {...props} />
}
`
  return `import { Link as RouteLink } from "@tanstack/react-router"
${props}
export function Link({href, ...props}:Props) {
  if (href.startsWith("/records/")) {
    return <RouteLink to="/records/$slug" params={{slug: href.slice(9)}} {...props} />
  }
  if (href === "/" || href === "/saved") return <RouteLink to={href} {...props} />
  return <a href={href} {...props} />
}
`
}
function common(id,put,raw){
  const f=framework(id)
  const base=f==='start'?'src':'app'
  const marker=f==='next'?client:''
  const view=(file,body)=>put(base+'/'+file,body)
  const app=file=>raw('app/'+file)
  for(const file of ['icons.tsx','picks.tsx','shop.css','records/[slug]/record.module.css'])view(file,app(file))
  for(const file of ['seed.server.ts','body.server.ts'])put('lib/'+file,raw('lib/'+file))
  const catalog=replace(raw('lib/catalog.server.ts'),'process.env.BLESS_SHOP_DB ??',
    'process.env.VESSEL_SHOP_DB ?? process.env.BLESS_SHOP_DB ??')
  put('lib/catalog.server.ts',catalog)
  view('shop-link.tsx',links(id))
  const moveLinks=source=>replace(source,'from "blessjs"','from "./shop-link"')
  view('shop.tsx',marker+moveLinks(replace(app('layout.tsx'),'import "./shop.css"\n','')))
  view('shelf.tsx',moveLinks(app('shelf.tsx')))
  let lib='import { listRecords, findRecord, readPicks } from "./catalog.server"\n'
  for(const {name,folder,field} of pages){
    const s=app(folder+'page.tsx')
    const [,sig,body]=s.match(/export async function load\((.*)\) \{([\s\S]+?)\n\}/)
    assert(sig.includes('LoadContext')&&body.includes(name==='record'?'findRecord':'listRecords'))
    lib+='\nexport async function '+name+'('+field+') {'+body+'\n}\n'
    const rel=prefix(folder)
    const ui=s.replace(/^import .* from "blessjs"\n/m,'')
      .replace(/^import .* from ".*catalog.server"\n/m,'')
      .replace(/^export const cache = .*\n/m,'')
      .replace(/export async function load\([\s\S]+?\n\}\n/,'')
      .replace('PageProps<typeof load>','{ data: Awaited<ReturnType<typeof '+name+'>> }')
      .replace(/\n{3,}/g,'\n\n')
    assert(!/blessjs|PageProps|LoadContext|export const cache /.test(ui))
    view(folder+'view.tsx',marker+'import { Link } from "'+rel+'shop-link"\n'+
      'import type { '+name+' } from "'+rel+'../lib/loaders.server"\n'+ui)
  }
  put('lib/loaders.server.ts',lib)
  const handlers=app('api/records/route.ts')
  if(f==='next')put('app/api/records/route.ts',handlers)
  else put('lib/api.server.ts',handlers.replaceAll('../../../lib/','./'))
}
function nextPages(put){
  put('pages/_app.tsx',`import type { AppProps } from 'next/app'
import Shop from '../app/shop'
import '../app/shop.css'
export default function App({ Component, pageProps }: AppProps) {
  return <Shop><Component {...pageProps} /></Shop>
}
`)
  for(const {name,folder} of pages){
    const file=name==='home'?'index':name==='record'?'records/[slug]':'saved'
    const up=name==='record'?'../../':'../'
    const body={
      home:'const request = { url: new URL(ctx.resolvedUrl, "http://127.0.0.1").href }\n  const data = await home({request})',
      record:'const data = await record({ params: {slug: ctx.params!.slug} })',
      saved:`const request = new Request("http://127.0.0.1/saved", {headers:{cookie:ctx.req.headers.cookie ?? ""}})
  const headers = new Headers()
  const data = await saved({request, headers})
  headers.forEach((v,k) => ctx.res.setHeader(k,v))`
    }[name]
    put('pages/'+file+'.tsx',`import type { GetServerSidePropsContext } from 'next'
import { ${name} } from '${up}lib/loaders.server'
import View from '${up}app/${folder}view'

export async function getServerSideProps(ctx: GetServerSidePropsContext<{slug:string}>) {
  ${body}
  return { props:{data} }
}
export default View
`)
  }
}
function nextApp(put){
  put('app/layout.tsx',`import type {ReactNode} from 'react'
import Shop from './shop'
import './shop.css'
export default function Root({children}:{children:ReactNode}) {
  return <html lang="en"><body><Shop>{children}</Shop></body></html>
}
`)
  const source={
    home:`({searchParams}: {searchParams: Promise<Record<string,string|string[]|undefined>>}) {
  const search = await searchParams
  const url = new URL('http://127.0.0.1')
  for (const [k,v] of Object.entries(search)) if(v !== undefined) url.searchParams.set(k,Array.isArray(v)?v[0]:v)
  const data = await home({request:{url:url.href}})`,
    record:`({params}: {params: Promise<{slug:string}>}) {
  const data = await record({params:await params})`,
    saved:`() {
  const request = new Request("http://127.0.0.1/saved",{headers:await headers()})
  const data = await saved({request, headers:new Headers()})`
  }
  for(const {name,folder} of pages){
    put('app/'+folder+'page.tsx',(name==='saved'?'import {headers} from "next/headers"\n':'')+`import View from './view'
import { ${name} } from '${prefix(folder)}../lib/loaders.server'
export const dynamic = 'force-dynamic'
export default async function Page${source[name]}
  return <View data={data} />
}
`)
  }
}

function reactRouter(put){
  put('app/root.tsx',`import { Links, Meta, Outlet, Scripts } from "react-router"
import Shop from "./shop"
import "./shop.css"
export default function Root() {
  return <html lang="en"><head><meta charSet="utf-8" /><Meta /><Links /></head>
    <body><Shop><Outlet /></Shop><Scripts /></body></html>
}
`)
  put('app/routes.ts',`import { index, route, type RouteConfig } from '@react-router/dev/routes'
export default [
  index("routes/home.tsx"),
  route("records/:slug", "routes/record.tsx"),
  route("saved","routes/saved.tsx"),
  route("api/records","routes/api.ts")
] satisfies RouteConfig
`)
  const body={
    home:'return home({request})',
    record:'return record({params:{slug:params.slug}})',
    saved:`const headers = new Headers()
  return data(await saved({request,headers}), {headers})`
  }
  for(const {name,folder} of pages){
    put('app/routes/'+name+'.tsx',(name==='saved'?'import {data} from "react-router"\n':'')+`import type {Route} from "./+types/${name}"
import { ${name} } from "../../lib/loaders.server"
import View from "../${folder}view"
export async function loader({params,request}: Route.LoaderArgs) {
  ${body[name]}
}
export default function Page({loaderData}: Route.ComponentProps) {
  return <View data={loaderData} />
}
`)
  }
  put('app/routes/api.ts',`import type { Route } from "./+types/api"
import { GET, POST } from "../../lib/api.server"
export function loader({request}:Route.LoaderArgs) { return GET(request) }
export function action({request}:Route.ActionArgs) { return POST(request) }
`)
}
function tanstack(put,router){
  put('src/router.tsx',router)
  put('src/routes/__root.tsx',`import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import sheet from '../shop.css?url'
import Shop from '../shop'
export const Route = createRootRoute({
  head: () => ({ links: [{ rel: 'stylesheet', href: sheet }] }),
  component: Root
})
function Root() {
  return <html lang="en"><head><HeadContent /></head>
    <body><Shop><Outlet /></Shop><Scripts /></body></html>
}
`)
  put('src/data.ts',`import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import {home,record,saved} from '../lib/loaders.server'
export const catalog = createServerFn({method:'GET'})
  .validator((query: string) => query)
  .handler(({data}) => home({request:{url:'http://127.0.0.1/'+data}}))
export const detail = createServerFn({method:'GET'})
  .validator((slug: string) => slug)
  .handler(({data}) => record({params:{slug:data}}))
export const picks = createServerFn({method:'GET'})
  .handler(() => saved({request:getRequest(),headers:new Headers()}))
`)
  const options={
    home:['/',"catalog","({location}) => catalog({data:location.searchStr})"],
    record:['/records/$slug',"detail","({params}) => detail({data:params.slug})"],
    saved:['/saved',"picks","() => picks()"]
  }
  for(const {name,folder} of pages){
    const [url,fn,load]=options[name]
    const file=name==='home'?'index':url.slice(1).replaceAll('/','.')
    put('src/routes/'+file+'.tsx',`import {createFileRoute} from '@tanstack/react-router'
import View from '../${folder}view'
import {${fn}} from '../data'
export const Route = createFileRoute('${url}')({
  loader: ${load},
  component: Page
})
function Page(){
  return <View data={Route.useLoaderData()} />
}
`)
  }
  put('src/routes/api.records.ts',`import {createFileRoute} from "@tanstack/react-router"
import {GET, POST} from "../../lib/api.server"
export const Route = createFileRoute("/api/records")({
  server:{ handlers:{
    GET:({request})=>GET(request),
    POST:({request})=>POST(request)
  } }
})
`)
}
export function project(id,router){
  const originalFiles={},data={}
  const raw=file=>{
    const input=join(original,file)
    originalFiles[path(input)]=digest(input)
    return text(input)
  }
  const put=(file,body)=>{
    assert(!Object.hasOwn(data,file))
    data[file]=body
  }
  common(id,put,raw)
  if(id==='next')nextApp(put)
  else if(id==='pages')nextPages(put)
  else if(id==='router-node')reactRouter(put)
  else if(id==='start')tanstack(put,router)
  else assert.fail(id)
  for(const file of files(join(original,'public'))){
    const input=join(original,'public',file)
    originalFiles[path(input)]=digest(input)
    put('public/'+file,readFileSync(input))
  }
  return {data,originalFiles,transfer:Object.fromEntries(Object.entries(data).map(([file,b])=>[file,hash(b)]))}
}
export function adapt(id,dir,out){
  const f=framework(id)
  const meta=generateControl(f,dir,4)
  const base=f==='start'?'src':'app'
  const router=f==='start'?text(join(dir,'src/router.tsx')):null
  for(const folder of [base,'public'])renameSync(join(dir,folder),dir+'-template-'+folder)
  const {data,originalFiles,transfer}=project(id,router)
  for(const [name,body] of Object.entries(data))save(join(dir,name),body)
  if(id==='pages'){
    const file=join(dir,'tsconfig.json')
    const config=json(file)
    config.include.push('pages/**/*.tsx','pages/**/*.ts')
    writeFileSync(file,print(config))
  }
  if(id==='router-node'){
    const file=join(dir,'router-node.mjs')
    writeFileSync(file,replace(text(file),"ico:'image/x-icon'","ico:'image/x-icon',woff2:'font/woff2'"))
  }
  if(f==='next')save(join(dir,'public/favicon.ico'),readFileSync(dir+'-template-public/favicon.ico'))
  const configs=files(dir,(rel)=>rel==='node_modules').filter(file=>!Object.hasOwn(transfer,file))
  const inputs=Object.fromEntries(configs.sort().map(file=>[file,digest(join(dir,file))]))
  const archive=lock(f)
  assert.equal(inputs['package-lock.json'],digest(archive))
  const build=buildControl(f,dir,join(dir,'../home'),join(out,id+'.txt'))
  for(const [name,sha] of Object.entries(transfer))assert.equal(digest(join(dir,name)),sha,name)
  const output=inventory(dir,f)
  return {id,versions:meta.versions,build,router,output,inputs,transfer,originalFiles,lock:path(archive)}
}

export const key=id=>id==='pages'?'next':id
export const orderOfArms=['vessel','next','router-node','pages','node','start']
export function checkAdaptation(a,out,payload){
  assert(framework(a.id)&&a.output.files>0&&a.output.bytes>0)
  assert.equal(a.build.id,framework(a.id))
  assert.equal(a.build.log,digest(join(out,a.id+'.txt')))
  assert.equal(a.lock,path(lock(framework(a.id))))
  assert.equal(a.inputs['package-lock.json'],digest(join(root,a.lock)))
  const {transfer,originalFiles}=project(a.id,a.router)
  assert.deepEqual(transfer,a.transfer)
  assert.deepEqual(originalFiles,a.originalFiles)
  for(const f of ['lib/catalog.server.ts','lib/body.server.ts','lib/seed.server.ts',
    ...Object.keys(transfer).filter(f=>f.startsWith('public/'))]){
    assert.equal(transfer[f],payload.rows[f],f)
  }
  const prefix=framework(a.id)==='start'?'src':'app'
  for(const f of ['icons.tsx','picks.tsx','records/[slug]/record.module.css','shop.css']){
    assert.equal(transfer[prefix+'/'+f],payload.rows['app/'+f],f)
  }
  assert.equal(a.versions.react,'19.3.1')
  assert.equal(a.versions['react-dom'],a.versions.react)
  assert(a.build.ms>0&&a.build.started<a.build.ended)
}
