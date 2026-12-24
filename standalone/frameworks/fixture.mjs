// Same application in the two additional frameworks. The common page,
// catalog, actions, styling and public assets come from the original fixture.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {dirname,join} from 'node:path'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {common,wave,root} from '../../bench/fixture.mjs'

const react={react:'19.3.1','react-dom':'19.3.1'}
const dev={'@types/node':'22.18.0','@types/react':'19.3.4','@types/react-dom':'19.3.0',
  typescript:'6.0.3',vite:'8.4.6'}
const rr='8.5.5'
export const bundles={
  router:{name:'listening-room-router',private:true,version:'0.0.0',type:'module',
    scripts:{build:'react-router typegen && tsc --noEmit && react-router build',
      start:'react-router-serve build/server/index.js'},
    dependencies:{...react,'react-router':rr,'@react-router/node':rr,'@react-router/serve':rr,isbot:'5.2.6'},
    devDependencies:{...dev,'@react-router/dev':rr}},
  start:{name:'listening-room-start',private:true,version:'0.0.0',type:'module',
    scripts:{build:'vite build && tsc --noEmit',start:'node .output/server/index.mjs'},
    dependencies:{...react,'@tanstack/react-start':'1.170.3','@tanstack/react-router':'1.172.1'},
    devDependencies:{...dev,'@vitejs/plugin-react':'6.4.0',nitro:'3.0.26122300'}}
}
const basic=JSON.parse(readFileSync(join(root,'bench/bless/tsconfig.json'),'utf8')).compilerOptions
const sha=data=>createHash('sha256').update(data).digest('hex')
const encode=value=>JSON.stringify(value,null,2)+'\n'
const cache=`import { readRecord } from './catalog.server'
const entries = new Map<string, { until: number, data: ReturnType<typeof readRecord> }>()
export function readCached(slug: string) {
  const value = entries.get(slug)
  const now = Date.now()
  if (value && value.until > now) return value.data
  if (entries.size >= 512) entries.delete(entries.keys().next().value!)
  const data = readRecord(slug)
  entries.set(slug, { until: now + 60_000, data })
  return data
}
`

function router(put,routes){
  put('vite.config.ts',`import { reactRouter } from '@react-router/dev/vite'
import { defineConfig } from 'vite'
export default defineConfig({ plugins: [reactRouter()] })
`)
  put('react-router.config.ts',`import type { Config } from '@react-router/dev/config'
export default { ssr: true } satisfies Config
`)
  put('tsconfig.json',encode({compilerOptions:{...basic,rootDirs:['.','./.react-router/types'],
    types:[...basic.types,'vite/client']},include:['app','vite.config.ts','react-router.config.ts','.react-router/types/**/*']}))
  put('app/root.tsx',`import { Links, Meta, Outlet, Scripts } from 'react-router'
import './style.css'

export default function Root() {
  return <html lang="en"><head><Meta /><Links /></head>
    <body><header>Frequency FM</header><Outlet /><Scripts /></body></html>
}
`)
  put('app/view.tsx','import { Link } from "react-router"\n'+common('view.tsx').replace('<Link href=','<Link to='))
  const list=[]
  for(const {key,path,slug,cache} of routes){
    list.push(path==='/'?`  index("routes/${key}.tsx")`:`  route("${path.slice(1).replace('$slug',':slug')}", "routes/${key}.tsx")`)
    const fn=cache?'readCached':'readRecord'
    put('app/routes/'+key+'.tsx',`import type { Route } from "./+types/${key}"
import View from "../view"
import { ${fn} } from "../${cache?'cache':'catalog'}.server"

export async function loader({ params }: Route.LoaderArgs) {
  return ${fn}(${slug?JSON.stringify(slug):'params.slug'})
}
export default function Page({ loaderData }: Route.ComponentProps) {
  return <View data={loaderData} />
}
`)
  }
  list.push('  route("api/pulse", "routes/pulse.ts")')
  put('app/routes/pulse.ts','import { GET } from "../pulse.server"\nexport function loader() { return GET() }\n')
  put('app/routes.ts',`import { index, route, type RouteConfig } from '@react-router/dev/routes'
export default [
${list.join(',\n')}
] satisfies RouteConfig
`)
}

function start(put,routes){
  put('vite.config.ts',`import { defineConfig } from 'vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
export default defineConfig({ plugins: [tanstackStart(), nitro({ preset: 'node-server' }), viteReact()] })
`)
  put('tsconfig.json',encode({compilerOptions:{...basic,types:[...basic.types,'vite/client']},include:['src','vite.config.ts']}))
  put('src/router.tsx',`import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  return createRouter({ routeTree, defaultPreload: false })
}
declare module '@tanstack/react-router' {
  interface Register { router: ReturnType<typeof getRouter> }
}
`)
  put('src/routes/__root.tsx',`import { createRootRoute, HeadContent, Outlet, Scripts } from '@tanstack/react-router'
import sheet from '../style.css?url'
export const Route = createRootRoute({
  head: () => ({ links: [{ rel: 'stylesheet', href: sheet }] }),
  component: Root
})
function Root() {
  return <html lang="en"><head><HeadContent /></head>
    <body><header>Frequency FM</header><Outlet /><Scripts /></body></html>
}
`)
  put('src/catalog.ts',`import { createServerFn } from '@tanstack/react-start'
import { readRecord } from './catalog.server'
import { readCached } from './cache.server'

export const loadFresh = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(({ data }) => readRecord(data))
export const loadCached = createServerFn({ method: 'GET' })
  .validator((slug: string) => slug)
  .handler(({ data }) => readCached(data))
`)
  put('src/view.tsx','import { Link } from "@tanstack/react-router"\n'+common('view.tsx').replace(
    '<Link href={data.slug === "index" ? "/records/blue-hour" : "/"}>',
    '<Link to={data.slug === "index" ? "/records/$slug" : "/"} params={{ slug: "blue-hour" }}>'
  ))
  for(const {path,slug,cache} of routes){
    const fn=cache?'loadCached':'loadFresh'
    const name=path==='/'?'index':path.slice(1).replaceAll('/','.')
    put('src/routes/'+name+'.tsx',`import { createFileRoute } from "@tanstack/react-router"
import { ${fn} } from "../catalog"
import View from "../view"

export const Route = createFileRoute("${path}")({
  loader: ({ params }) => ${fn}({ data: ${slug?JSON.stringify(slug):'params.slug'} }),
  component: Page
})
function Page() {
  return <View data={Route.useLoaderData()} />
}
`)
  }
  put('src/routes/api.pulse.ts',`import { createFileRoute } from "@tanstack/react-router"
import { GET } from "../pulse.server"
export const Route = createFileRoute("/api/pulse")({
  server: { handlers: { GET: () => GET() } }
})
`)
}

export function application(framework,count=100,dir){
  assert(Object.hasOwn(bundles,framework))
  assert(Number.isSafeInteger(count)&&count>=3&&count<=10000)
  const routes=[{key:'index',path:'/',slug:'index'},
    {key:'record',path:'/records/$slug'},{key:'cached',path:'/archive/$slug',cache:true}]
  for(let i=1;i<=count-3;i++){
    const slug='r'+String(i).padStart(4,'0')
    routes.push({key:slug,slug,path:'/sets/'+slug})
  }
  const inputs={}
  function put(name,body){
    assert(!Object.hasOwn(inputs,name))
    inputs[name]=sha(body)
    if(!dir)return
    const dest=join(dir,name)
    mkdirSync(dirname(dest),{recursive:true})
    writeFileSync(dest,body,{flag:'wx'})
  }
  const source=framework==='router'?'app/':'src/'
  put('package.json',encode(bundles[framework]))
  put(source+'catalog.server.ts',common('catalog.server.ts'))
  put(source+'cache.server.ts',cache)
  put(source+'pulse.server.ts',common('route.ts'))
  put(source+'style.css',common('style.css'))
  put('public/poster.svg',common('poster.svg'))
  put('public/wave.svg',wave)
  if(framework==='router')router(put,routes)
  else start(put,routes)
  return {pages:count,api:1,sha256:sha(JSON.stringify(inputs)),inputs}
}
