// A single production build containing public snapshots, live pages, a
// private API, islands, and a dynamic route with only some known parameters.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { build, cli, command, explain, json, root, serve, text, watchErrors } from './support.mjs'
import { testSDK } from './test-sdk.mjs'

const packed = process.argv.includes('--packed')
const sdk = packed ? 'vessel-react' : 'blessjs'
mkdirSync(join(root,'.work'),{recursive:true})
const app = mkdtempSync(join(root,'.work/mixed-site-'))
const dir = join(app,packed ? '.vessel' : '.bless')
const output = join(dir,'build')
const manifest = () => json(join(output,'manifest.json'))
const bin = packed ? testSDK(app) : cli
const env = { ...process.env, SITE_PHASE:'live', VESSEL_ORIGIN:'https://site.example' }
const compile = rev => build(app,{...env,SITE_PHASE:rev},bin)
const nav = {accept:'application/vnd.vessel+json'}
const forwarded = {
  forwarded:'for=192.0.2.7;host=ignored.example;proto=http',
  'x-forwarded-for':'192.0.2.7, 192.0.2.8', 'x-real-ip':'192.0.2.7',
  'x-forwarded-proto':'http', 'x-forwarded-host':'ignored.example', 'x-forwarded-port':'8090'
}
const put = (file,source) => {
  const path = join(app,file)
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,source)
}
const post = `
  import { useState } from 'react'
  import type { LoadContext, PageProps } from '${sdk}'
  import { appendFileSync } from 'node:fs'
  export const prerender = true as const
  export const generateStaticParams = () => [{slug:'one'},{slug:'café'}]
  export function load({params,request}:LoadContext<'slug'>) {
    const phase = process.env.SITE_PHASE
    if (${JSON.stringify(Object.keys(forwarded))}.some(key=>request.headers.has(key))) throw Error('Unexpected proxy field')
    appendFileSync('calls',phase+' '+params.slug+'\\n')
    return {name:phase+' '+params.slug,cookie:request.headers.get('cookie'),
      origin:new URL(request.url).origin,target:new URL(request.url).pathname, payload:'x'.repeat(262145)}
  }
  export default function Page({data}:PageProps<typeof load>) {
    const [n,inc] = useState(0)
    return <main><title>{data.name}</title><h1>{data.name}</h1><button onClick={()=>inc(n+1)}>{n}</button></main>
  }
`
function fixture() {
  put('tsconfig.json',text(join(root,'tests/fixture/tsconfig.json')))
  put('vessel.config.json',JSON.stringify({ trailingSlash:'never',redirects:[
    {source:'/legacy',destination:'/posts/one',permanent:true},
    {source:'/old.txt',destination:'/posts/one?a=1#anchor'},
    {source:'/outside',destination:'https://redirect.example/next'},
    {source:'/stories/:slug',destination:'/posts/[slug]'},
    {source:'/stories/fixed',destination:'/other'}
  ] }))
  put('public/logo.txt','Logo')
  put('public/old.txt','Never exposed')
  put('app/page.tsx',`
    import {onShutdown} from '${sdk}/server'
    import {appendFileSync} from 'node:fs'
    export const prerender = true
    export function load(){
      onShutdown(()=>appendFileSync('closed',process.env.SITE_PHASE+'\\n'))
      return {title:process.env.SITE_PHASE!}
    }
    export default function Page({data}:{data:{title:string}}) {return <main>{data.title}</main>}
  `)
  put('app/posts/[slug]/page.tsx',post)
  put('app/live/page.tsx',`
    import { Link } from '${sdk}'
    export default function Page(){return <Link href="/posts/one">Open post</Link>}
  `)
  put('app/widget/page.tsx',`
    import { useState } from 'react'
    import type { PageProps } from '${sdk}'
    export const prerender = true
    export function load(){return {likes:24,unused:'SKIP_IN_HTML'}}
    function Heart({likes}:{likes:number}) {
      const [n,inc]=useState(likes)
      return <button onClick={()=>inc(n+1)}>{n}</button>
    }
    export default function Page({data}:PageProps<typeof load>) {
      return <main><h1>Read this</h1><aside><Heart likes={data.likes}/></aside></main>
    }
  `)
  put('app/docs/[...parts]/page.tsx',`
    import type { LoadContext, PageProps } from '${sdk}'
    export const prerender = true
    export const generateStaticParams = () => [{parts:['a','b']}]
    export function load({params}:LoadContext<never,'parts'>){return {value:process.env.SITE_PHASE+' '+params.parts.join('/')}}
    export default function Page({data}:PageProps<typeof load>){return <p>{data.value}</p>}
  `)
  put('app/private/page.tsx',`
    import type { LoadContext } from '${sdk}'
    export const prerender = false
    export function generateStaticParams(){throw Error("Private generator executed")}
    let reads = 0
    export async function load({request,headers}:LoadContext){
      if(process.env.SITE_PHASE!=='live') throw Error('Private loader executed')
      const n = ++reads
      const user = request.headers.get('cookie') ?? 'private'
      await new Promise<void>(resolve=>setImmediate(resolve))
      request.signal.throwIfAborted()
      headers.set('X-Read-Number',String(n))
      headers.set('X-Read-User',user)
      return {title:user.startsWith('wide=')?(user+'|').repeat(3072):user}
    }
    export default function Page({data}:{data:{title:string}}) {return <main>{data.title}</main>}
  `)
  put('app/unknown/[id]/page.tsx',`
    export function generateStaticParams(){throw Error('Requires explicit prerender opt-in')}
    export default function Page(){return <main>dynamic</main>}
  `)
  // The three browser modules are identical. An input optimization must
  // follow the individual loader, even when the compiler shares view work.
  for (const [name,loader] of [
    ['params',`export function load({params,headers}:LoadContext<'id'>){headers.set('X-Entry',params.id);return params.id}`],
    ['direct',`export function load({request}:LoadContext<'id'>){return request.headers.get('cookie')}`],
    ['indirect',`export function load(){return (arguments[0] as LoadContext).request.headers.get('cookie')}`]
  ]) put('app/'+name+'/[id]/page.tsx',`
    import type { LoadContext, PageProps } from '${sdk}'
    ${loader}
    export default function Page({data}:PageProps<typeof load>) {return <main>{data}</main>}
  `)
  put('app/worker/route.ts',`
    export function GET(){return Response.json({pid:process.pid,parent:process.ppid})}
  `)
  put('app/lookup/[id]/route.ts',`
    let calls = 0
    export function GET(_request:Request,{params}:{params:{id:string}}) {
      return Response.json({id:params.id,calls:++calls},{headers:{'cache-control':'public, max-age=60'}})
    }
    export function HEAD(req:Request) {
      return new Response(null,{headers:{'x-read-user':req.headers.get('cookie')!}})
    }
    export async function POST(req:Request) {
      return Response.json([req.method,req.headers.get('cookie'),await req.text()])
    }
  `)
  put('app/viewer/route.ts',`
    export function GET() {
      const req = arguments[0] as Request
      const copy = req.clone()
      req.headers.set('cookie','changed')
      const h = copy.headers
      if (!(req instanceof Request) || !(req.headers instanceof Headers) ||
          !(req.signal instanceof AbortSignal) || req.signal.aborted || copy.signal.aborted ||
          ['x-bless-route','x-forwarded-host','forwarded','x-real-ip','connection'].some(key => h.has(key)))
        throw Error('invalid web request')
      return Response.json([h.get('cookie'),copy.url,h.get('host'),h.get('authorization'),h.get('accept-language')],
        {headers:{'x-observed':copy.method+' '+h.get('cookie')}})
    }
  `)
}

async function behindProxy(server, engine, first) {
  // Exercise an actual extra HTTP hop. A proxy may append forwarding fields
  // even on anonymous navigations. Their contents never select the origin.
  const proxy = createServer((incoming,outgoing)=>{
    const upstream = request(server.url+incoming.url,{
      method:incoming.method, headers:{...incoming.headers,...forwarded}
    }, response=>{
      outgoing.writeHead(response.statusCode,response.headers)
      response.pipe(outgoing)
    })
    upstream.on('error',()=>outgoing.destroy())
    incoming.pipe(upstream)
  })
  proxy.listen(0,'127.0.0.1')
  await once(proxy,'listening')
  try {
    const base = 'http://127.0.0.1:'+proxy.address().port+'/posts/one'
    const read = (headers,method='GET',suffix='')=>fetch(base+suffix,{headers,method,signal:AbortSignal.timeout(4000)})
    const html = await read({})
    assert.equal(html.headers.get('x-bless-cache'),'prerender',engine+' behind proxy')
    assert.match(await html.text(),/first one/)
    const head = await read(nav,'HEAD')
    assert.equal(head.headers.get('x-bless-cache'),'prerender')
    assert.equal(await head.text(),'')
    const browser = {...nav,'x-vessel-build':first.id,'sec-fetch-dest':'empty'}
    for (const extra of [null,{cookie:'uid=member'},{authorization:'Bearer local'},{'x-forwarded-user':'a'},
      {'x-forwarded-client-cert':'certificate'},{'x-forwarded-for-user':''},{'x-tenant':'alpha'},
      {'cache-control':'no-cache'},null]) {
      const response = await read({...browser,...extra})
      assert.equal(response.headers.get('x-bless-cache'),extra?'fresh':'prerender',JSON.stringify(extra))
      assert.equal(response.headers.get('cache-control'),'private, no-store')
      const {data} = await response.json()
      assert.equal(data.origin,'https://site.example')
      assert.equal(data.name,extra?'live one':'first one')
      assert.equal(data.cookie,extra?.cookie??null)
    }
    assert.equal((await (await read(nav,'GET','?preview')).json()).data.name,'live one')
    assert.deepEqual(await (await read({...browser,'x-vessel-build':'previous'})).json(),{reload:true})
    console.log(engine,'verified anonymous and private reads through a forwarding proxy')
  } finally {
    proxy.closeAllConnections()
    await new Promise(resolve=>proxy.close(resolve))
  }
}

async function check(server, engine, first) {
  const { get } = server
  const raw = await get('/')
  assert.equal(raw.headers.get('x-bless-engine'), engine)
  assert.equal(raw.headers.get('x-bless-cache'),'prerender')
  const home = await raw.text()
  assert.match(home,/<main>first<\/main>/)
  assert.doesNotMatch(home,/<script|__bless/)
  const widget = await (await get('/widget')).text()
  assert.match(widget,/data-vessel-root="0"/)
  assert.doesNotMatch(widget,/SKIP_IN_HTML/)
  for (const path of ['/posts/one','/posts/caf%C3%A9','/docs/a/b']) {
    const test = first.prerendered.find(item => item.path === decodeURIComponent(path))
    for (const media of ['text/html',nav.accept,'application/vnd.bless+json']) {
      const data = media !== 'text/html'
      const meta = data ? test.json : test.html
      const headers = { accept:media,'x-vessel-build':first.id,'accept-encoding':'gzip' }
      const res = await get(path,{headers})
      assert.equal(res.status,200)
      assert.equal(res.headers.get('x-bless-cache'),'prerender',path)
      assert.match(res.headers.get('vary'),/Accept, Accept-Encoding/)
      assert.equal(res.headers.get('cache-control'),'private, no-store')
      assert.match(res.headers.get('content-type'),data ? /application\/json/ : /text\/html/)
      assert.equal(Number(res.headers.get('content-length')),meta.gzip ?? meta.bytes)
      const body = await res.text()
      assert.equal(Buffer.byteLength(body),meta.bytes)
      assert.match(body,/first /)
      if (data) assert.equal(JSON.parse(body).build,first.id)
      const head = await get(path,{method:'HEAD',headers})
      assert.equal(head.status,200)
      assert.equal(head.headers.get('x-bless-cache'),'prerender')
      assert.equal(head.headers.get('content-length'),res.headers.get('content-length'))
      assert.equal(await head.text(),'')
    }
  }
  await behindProxy(server,engine,first)
  for (const extra of [{cookie:'uid=private'},{cookie:''},{authorization:'Bearer local'},
    {'x-private-key':'abc'},{'x-forwarded-user':'x'},{'x-bless-route':'__public'},{range:'bytes=0-4'},
    {'cache-control':'no-cache'},{pragma:'no-cache'},{'if-none-match':'*'}]) {
    const res = await get('/posts/one',{headers:{...nav,...extra}})
    assert.notEqual(res.headers.get('x-bless-cache'),'prerender',JSON.stringify(extra))
    const result = await res.json()
    assert.equal(result.data.name,'live one')
    assert.equal(result.data.cookie,extra.cookie ?? null)
  }
  for (const path of ['/posts/unlisted','/posts/one?preview=1','/posts/%6Fne','/docs/a/more']) {
    const res = await get(path,{headers:nav})
    assert.match(JSON.stringify((await res.json()).data),/live /,path)
  }
  for (const fields of [{'x-vessel-build':'stale'},{'sec-fetch-dest':'empty'}]) {
    const res = await get('/posts/one',{headers:{...nav,...fields}})
    assert.deepEqual(await res.json(),{reload:true})
  }
  assert.equal((await get('/legacy',{redirect:'manual'})).status,308)
  for (const [path,location] of [
    ['/old.txt','/posts/one?a=1#anchor'], ['/old.txt?q=two','/posts/one?a=1&q=two#anchor'],
    ['/stories/fixed','/posts/fixed'], ['/stories/two','/posts/two'], ['/outside','https://redirect.example/next']
  ]) {
    const res = await get(path,{redirect:'manual'})
    assert.equal(res.status,307,path)
    assert.equal(res.headers.get('location'),location)
    const data = await get(path,{headers:nav,redirect:'manual'})
    assert.equal(data.status,200)
    assert.equal(data.headers.get('x-bless-redirect'),'1')
    assert.deepEqual(await data.json(),{redirect:location})
  }
  assert.equal((await get('/logo.txt/',{redirect:'manual'})).status,308)
  assert.equal((await get('/posts/one/',{redirect:'manual'})).status,308)
  assert.equal((await get('/posts/one',{method:'POST'})).status,405)
  // Only the imported modules are shared. Verify separate requests,
  // headers and results both while importing and once the route is warm.
  const reads = new Set()
  for (let pass=0;pass<2;pass++) await Promise.all(Array.from({length:24},async (_,i)=>{
    const cookie = (pass?'wide=':'member=')+i
    const title = pass ? (cookie+'|').repeat(3072) : cookie
    const headers = {...(i%3===1 && nav),cookie,'accept-encoding':pass?'gzip':'identity'}
    const method = i%3===2?'HEAD':'GET'
    const res = await get('/private',{headers,method})
    assert.equal(res.status,200)
    assert.equal(res.headers.get('x-bless-cache'),'fresh')
    assert.equal(res.headers.get('cache-control'),'private, no-store')
    assert.equal(res.headers.get('x-read-user'),cookie)
    assert.equal(res.headers.get('content-encoding'),pass?'gzip':null)
    if (pass) {
      const bytes=Number(res.headers.get('content-length'))
      assert.ok(bytes>0 && bytes<Buffer.byteLength(title))
    }
    reads.add(Number(res.headers.get('x-read-number')))
    if (method==='HEAD') assert.equal(await res.text(),'')
    else if (headers.accept) assert.equal((await res.json()).data.title,title)
    else assert((await res.text()).includes('<main>'+title+'</main>'))
  }))
  assert.deepEqual([...reads].sort((a,b)=>a-b),Array.from({length:48},(_,i)=>i+1))
  assert.match(await (await get('/private')).text(),/<main>private<\/main>/)
  for (const name of ['params','direct','indirect']) {
    const path = '/'+name+'/blue'
    const route = first.routes.find(route=>route.pattern==='/'+name+'/[id]')
    assert.equal(route.omitRequest,name==='params'?true:undefined)
    for (const cookie of ['user=one','user=two']) {
      const res = await get(path,{headers:{...nav,cookie}})
      assert.equal(res.status,200)
      assert.equal(res.headers.get('x-bless-cache'),'fresh')
      assert.equal(res.headers.get('x-entry'),name==='params'?'blue':null)
      assert.equal((await res.json()).data,name==='params'?'blue':cookie)
    }
  }
  const omitGet = path => first.routes.find(route=>route.pattern===path).omitGetRequest
  assert.equal(omitGet('/worker'),true)
  assert.equal(omitGet('/lookup/[id]'),true)
  assert.equal(omitGet('/viewer'),undefined)
  for (let i=1; i<=2; i++) {
    const id = 'album'+i, path = '/lookup/'+id, cookie = 'user='+i, headers = {cookie}
    const response = await get(path,{headers})
    assert.equal(response.headers.get('cache-control'),'private, no-store')
    assert.deepEqual(await response.json(),{id,calls:i})
    const head = await get(path,{method:'HEAD',headers})
    assert.equal(head.headers.get('x-read-user'),cookie)
    const post = await get(path,{method:'POST',headers,body:id})
    assert.deepEqual(await post.json(),['POST',cookie,id])
    const entry = '/viewer?entry='+id+'%2Fblue'
    const authorization = 'Bearer local'+i
    for (const method of ['GET','HEAD']) {
      const viewer = await get(entry,{method,headers:{...headers,...forwarded,authorization,
        'accept-language':'en-US, en;q=0.8','x-bless-route':'forged'}})
      assert.equal(viewer.status,200)
      assert.equal(viewer.headers.get('x-observed'),method+' '+cookie)
      if (method === 'HEAD') assert.equal(await viewer.text(),'')
      else assert.deepEqual(await viewer.json(),[cookie,'https://site.example'+entry,
        'site.example',authorization,'en-US, en;q=0.8'])
    }
  }
  // Send the same valid authority around a duplicate on a real connection.
  for (const duplicate of [false,true,false]) {
    const fields = ['Host','site.example','X-Note','host']
    if (duplicate) fields.push('hOsT','site.example')
    const call = request(server.url+'/worker',{headers:fields,signal:AbortSignal.timeout(5000)})
    call.end()
    const [response] = await once(call,'response')
    response.resume()
    await once(response,'end')
    assert.equal(response.statusCode,duplicate ? 400 : 200)
  }
  assert.match(await (await get('/unknown/x')).text(),/<main>dynamic<\/main>/)
  assert.equal(await (await get('/logo.txt')).text(),'Logo')
  assert.equal((await get('/prerender/0.json')).status,404)
  assert.equal((await get('/prerender.bin')).status,404)
  console.log(engine,'served public HTML, islands, gzip and data while keeping private, stale, dynamic and redirected requests separate')
}

async function withoutRenderer(server) {
  const {pid,parent} = await (await server.get('/worker')).json()
  assert.equal(parent,server.pid)
  assert.notEqual(pid,server.pid)
  const calls = text(join(app,'calls'))
  process.kill(pid,'SIGSTOP')
  try {
    const timed = (path,headers) => server.get(path,{headers,redirect:'manual',signal:AbortSignal.timeout(2000)})
    const logo = await timed('/logo.txt?v=1')
    assert.equal(await logo.text(),'Logo')
    assert.equal((await timed('/logo.txt',{'if-none-match':logo.headers.get('etag')})).status,304)
    assert.equal((await timed('/legacy')).status,308)
    assert.equal((await timed('/stories/fixed')).headers.get('location'),'/posts/fixed')
    const large = await timed('/posts/one',{...nav,...forwarded,'accept-encoding':'identity'})
    assert.equal((await large.json()).data.payload.length,262145)
    assert.deepEqual(await (await timed('/old.txt',nav)).json(),{redirect:'/posts/one?a=1#anchor'})
    for (const [path,headers] of [['/',{}],['/posts/one',nav],['/posts/caf%C3%A9',{}],['/docs/a/b',nav]]) {
      const response = await server.get(path,{headers,signal:AbortSignal.timeout(2000)})
      assert.equal(response.headers.get('x-bless-cache'),'prerender')
      assert.match(await response.text(),/first/)
    }
  } finally { process.kill(pid,'SIGCONT') }
  assert.equal(text(join(app,'calls')),calls)
  console.log('Blood delivered pages and navigation while the renderer was stopped')
}

async function browserCheck(server) {
  const { chromium } = await import('playwright')
  const browser = await chromium.launch(process.env.CHROME ? { executablePath:process.env.CHROME } : {channel:'chrome'})
  try {
    const page = await browser.newPage()
    const errors = watchErrors(page)
    await page.goto(server.url+'/widget')
    await page.getByRole('button',{name:'24'}).click()
    await page.getByRole('button',{name:'25'}).waitFor()
    await page.goto(server.url+'/live')
    await page.evaluate(() => { window.keptDocument = true })
    const wait = page.waitForResponse(r => r.url().endsWith('/posts/one') && r.request().resourceType()==='fetch')
    await page.getByText('Open post').click()
    const response = await wait
    assert.equal(response.headers()['x-bless-cache'],'prerender')
    await page.getByRole('heading',{name:'first one'}).waitFor()
    assert.equal(await page.evaluate(() => window.keptDocument),true)
    await page.getByRole('button',{name:'0'}).click()
    await page.getByRole('button',{name:'1'}).waitFor()
    assert.deepEqual(errors,[])
    console.log('Real browser hydrated one control and navigated to built data without a document reload')
  } finally { await browser.close() }
}

function failedBuild(source,pattern,expected) {
  put('app/posts/[slug]/page.tsx',source)
  const result = spawnSync(process.execPath,[bin,'build'],{cwd:app,env,timeout:15000,encoding:'utf8'})
  assert.equal(result.status,1,result.stderr)
  assert.match(result.stderr,pattern)
  assert.equal(manifest().id,expected)
  assert.ok(!readdirSync(dir).some(file=>file.startsWith('stage-')))
}

try {
  fixture()
  assert.match(compile('first'),/Prerendered 5 public paths/)
  const first = manifest()
  assert.deepEqual(text(join(app,'calls')).trim().split('\n'),['first one','first café'])
  assert.equal(text(join(app,'closed')),'first\n')
  assert.equal(first.prerendered.length,5)
  assert.equal(explain(app,'/posts/one',env,bin).build.prerender.eligible,true)
  assert.equal(explain(app,'/posts/one?param',env,bin).build.prerender.eligible,false)
  assert.equal(explain(app,'/posts/unlisted',env,bin).build.prerender,undefined)
  assert.match(command(app,['explain','/'],env,bin),/Prerendered/)
  compile('first')
  assert.equal(manifest().id,first.id)
  const servers = []
  try {
    for (const engine of ['node','blood']) {
      const server = await serve(app,{engine,bin,env})
      servers.push(server)
      await check(server,engine,first)
      if (engine === 'blood') {
        await withoutRenderer(server)
        if (process.argv.includes('--browser')) await browserCheck(server)
      }
    }
    compile('second')
    const second = manifest()
    assert.notEqual(second.id,first.id)
    for (const server of servers) assert.match(await (await server.get('/')).text(),/<main>first<\/main>/)
    const next = await serve(app,{bin,env})
    try {
      const res = await next.get('/posts/one',{headers:nav})
      assert.equal((await res.json()).data.name,'second one')
      const old = await next.get('/posts/one',{headers:{...nav,'x-vessel-build':first.id}})
      assert.deepEqual(await old.json(),{reload:true})
    } finally { await next.stop() }
    console.log('Data-only changes changed build identity and old servers retained their original release')
  } finally { for (const server of servers) await server.stop() }
  const id = manifest().id
  failedBuild(post.replace('params,request','params,request,headers').replace('const phase',`headers.set('Set-Cookie','secret=1');const phase`),/response header set-cookie/,id)
  failedBuild(post.replace("{slug:'café'}","{slug:'one'}"),/Duplicate/,id)
  failedBuild(post.replace("{slug:'one'}","{slug:'../escape'}"),/safe, non-empty/,id)
  failedBuild(post.replace('generateStaticParams','unlistedParams'),/generateStaticParams/,id)
  failedBuild('export const cache = {seconds:10}\n'+post,/timed cache/,id)
  failedBuild('export const stream = true\n'+post,/streaming/,id)
  console.log('A failed public render or invalid path left the last good build intact')
} finally { rmSync(app,{recursive:true,force:true}) }
