import assert from 'node:assert/strict'
import { mkdtempSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { omitsGetRequest, splitPage } from '../packages/blessjs/src/split.mjs'
import { prerenderFiles, readBuild, writeNativeRoutes } from '../packages/blessjs/src/manifest.mjs'
import { publicRead } from '../packages/blessjs/src/cache.mjs'
import { transportOnly } from '../packages/blessjs/src/origin.mjs'
import { staticStore } from '../packages/blessjs/src/assets.mjs'

function manifest() {
  return {
    version:1, id:'1234567890abcdef', dev:false, assets:[], prerenderBytes:8332,
    routes:[{ id:'page', pattern:'/docs/[slug]', kind:'page', prerender:true, browser:{}, server:[] }],
    prerendered:[{path:'/docs/café', route:'page', html:{bytes:8192,gzip:128}, json:{bytes:12}}]
  }
}

test('only an explicit literal may execute a loader while building a regular app', () => {
  const compile = source => splitPage(source + '\nexport default function Page(){return <p/>}')
  for (const value of ['true','true as const','true satisfies boolean','(true as boolean) satisfies boolean'])
    assert.equal(compile('export const prerender='+value).prerender,true)
  for (const source of ['','export const prerender=false','export let prerender=true',
    'export const prerender=!!1','export const prerender=Boolean(true)',
    'export const prerender=process.env.PUBLIC==="yes"',
    'export function generateStaticParams(){return []}'])
    assert.equal(compile(source).prerender,undefined,source)
})

test('only immutable local loaders with a closed signature can omit the Web Request', () => {
  const check = source => splitPage(source + '\nexport default function Page(){return <p/>}').omitRequest
  for (const source of [
    'export async function load(){ return 1 }',
    'export function load({params}: Input) {return params.id}',
    'export const load = ({params: {id}, headers: out}) => id',
    'export const load = async function({ "headers": out }) {out.set("x-done","ok")}'
  ]) assert.equal(check(source),true,source)
  for (const source of [
    'export function load(context) { return context.request.url }',
    'export function load({request: r}) { return r.url }',
    'export function load({params,...rest}) { return rest.request.url }',
    'export function load({[key]: r}) { return r.url }',
    'export const load = ({params} = other) => params.id',
    'export function load(...args) { return args[0].request.url }',
    'export function load() { return arguments[0].request.method }',
    'export function load() { return argu\\u006dents[0].request.method }',
    'export function load({params}) { return eval(expression) }',
    'export function load({params}) { if (params.id) load = other; return params.id }',
    'export let load = () => 1',
    'export const load = wrapper(() => 1)',
    'export { load } from "./external.server"',
    'function read() {return 1}; export {read as load}'
  ]) assert.equal(check(source),undefined,source)
  assert.throws(()=>check('export function load() { return 1 }; load = other'),/browser expression/)
})

test('only a local immutable GET with an unobservable first argument can skip its Request', () => {
  const check = source => omitsGetRequest(source+'; export { read as GET }')
  for (const source of [
    'function read(){return Response.json(1)}',
    'var read = async () => Response.json(1)',
    'const read = (_req,{params}) => Response.json(params)',
    'async function read(_request, ctx) { return new Response(ctx.params.id) }'
  ]) assert.equal(check(source),true,source)
  for (const source of [
    'function read(request){ return request }',
    'function read(request){ return {request} }',
    'function read(request){ return () => request.url }',
    'function read(request,ctx=request){ return ctx }',
    'function read(request){ return other[request] }',
    'function read(request){ request ??= other; return 1 }',
    'function read(request=other){return 1}',
    'function read({headers}){return 1}',
    'function read(...args){return args[0].headers}',
    'function read(){return arguments[0].url}',
    'function read(){return (()=>arguments[0])()}',
    'function read(){return argu\\u006dents[0].headers}',
    'function read(request){return eval(code)}',
    'function read(){return 1}; function swap(){read = other}',
    'let read = () => 1; read = other',
    'const read = wrapper(() => 1)',
    'const {read} = handlers',
    'function* read(){yield 1}',
    'import {read} from "./external.mjs"'
  ]) assert.equal(check(source),false,source)
  assert.equal(omitsGetRequest('export {GET} from "./external.mjs"'),false)
  assert.equal(omitsGetRequest('invalid syntax'),false)
})

test('page metadata cannot inject file paths, types or response policy', () => {
  const m = manifest()
  Object.assign(m.prerendered[0].html, { file:'../secret', type:'text/plain', cache:'public',offset:-1,total:100 })
  m.routing = {trailingSlash:'always',redirects:[]}
  const [doc,nav] = prerenderFiles(m)
  assert.equal(doc.target,'/docs/caf%C3%A9/')
  assert.equal(doc.path,'html:'+doc.target)
  assert.equal(doc.file,'prerender.bin')
  assert.equal(doc.compressed,doc.file)
  assert.deepEqual([doc.offset,nav.offset,doc.total,nav.total],[0,8320,8332,8332])
  assert.equal(doc.type,'text/html; charset=utf-8')
  assert.equal(nav.file,doc.file)
  assert.equal(nav.path,'json:'+doc.target)
  assert.equal(nav.type,'application/json; charset=utf-8')
  assert.equal(nav.compressed,undefined)
  for (const item of [doc,nav]) assert.equal(item.cache,'private, no-store')
})

test('both adapters reject mismatched or shadowed page entries at startup', t => {
  const dir = mkdtempSync(join(tmpdir(),'vessel-manifest-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const load = value => {
    writeFileSync(join(dir,'manifest.json'),JSON.stringify(value))
    return readBuild(dir)
  }
  const old = manifest()
  delete old.prerendered
  delete old.prerenderBytes
  assert.equal(load(old).pageFiles,undefined)
  for (const change of [
    m=>m.prerendered=null, m=>m.prerendered={}, m=>m.dev=true, m=>m.id='invalid',
    m=>delete m.prerendered, m=>delete m.prerenderBytes, m=>m.prerenderBytes--, m=>m.prerenderBytes++,
    m=>m.prerenderBytes=Number.MAX_SAFE_INTEGER+1, m=>m.prerenderBytes='8332',
    m=>m.id=[m.id], m=>m.prerendered.push(m.prerendered[0]),
    (m,r,p)=>m.assets.push({path:p.path,kind:'public',file:'public/docs/file'}),
    (m,r,p)=>m.routes.push({...r,id:'literal',pattern:p.path}),
    (m,r)=>r.prerender='false', (m,r)=>r.prerender=false, (m,r)=>r.kind='api',
    (m,r)=>r.seconds=30,(m,r)=>r.stream=true,(m,r)=>r.browser.action=true,
    (m,r,p)=>p.route='another', (m,r,p)=>p.path='/docs/..', (m,r,p)=>p.path='/docs/'+'é'.repeat(1400),
    (m,r,p)=>p.path='/docs/\ud800', (m,r,p)=>p.path='/docs/one\n',
    (m,r,p)=>p.html.bytes=1.5, (m,r,p)=>p.html.gzip=0, (m,r,p)=>p.html.gzip=p.html.bytes,
    (m,r,p)=>p.json=null, (m,r,p)=>p.json.bytes=Number.MAX_SAFE_INTEGER+1
  ]) {
    const m = manifest()
    change(m,m.routes[0],m.prerendered[0])
    assert.throws(()=>load(m),/Invalid prerendered page/,String(change))
  }
  const m = load(manifest())
  const worker = readBuild(dir,{renderer:true})
  assert.equal(worker.pageFiles,undefined)
  assert.equal(worker.prerendered,undefined)
  assert.equal(worker.prerenderBytes,undefined)
  assert.deepEqual(worker.routes,m.routes)
  const file = join(dir,'prerender.bin')
  const check = () => {
    assert.throws(()=>writeNativeRoutes(join(dir,'routes.tsv'),dir,m),/differs from the build/)
    assert.throws(()=>staticStore(dir,m.pageFiles,true),/differs from the build/)
  }
  writeFileSync(file,'truncated')
  check()
  const [html,gzip,json] = [Buffer.alloc(8192,0x61),Buffer.alloc(128,0x62),Buffer.alloc(12,0x63)]
  writeFileSync(file,Buffer.concat([html,gzip,json]))
  const store = staticStore(dir,m.pageFiles,true)
  const [doc,nav] = m.pageFiles
  assert.deepEqual(store.get(doc.path).raw,html)
  assert.deepEqual(store.get(doc.path).gz,gzip)
  assert.deepEqual(store.get(nav.path).raw,json)
  assert.equal(store.get(nav.path).gz,undefined)
  assert.equal(staticStore(dir,m.pageFiles,false).get(doc.path).raw,undefined)
  renameSync(file,join(dir,'other'))
  symlinkSync('other',file)
  check()
})

test('an empty private header is enough to bypass a prerendered page', () => {
  const headers = {host:'demo',accept:'text/html','sec-fetch-dest':'document','content-length':'0'}
  for (const method of ['GET','HEAD']) {
    assert.equal(publicRead({method,headers}),true)
    for (const name of ['cookie','authorization','proxy-authorization','cache-control','pragma',
      'range','if-match','x-custom','x-forwarded-user','x-api-key','transfer-encoding','x-bless-user'])
      assert.equal(publicRead({method,headers:{...headers,[name]:''}}),false,name)
    assert.equal(publicRead({method,headers:{...headers,'content-length':'1'}}),false)
  }
  for (const method of ['POST','PUT','OPTIONS']) assert.equal(publicRead({method,headers}),false)
})

test('anonymous pages can ignore only the forwarding fields hidden from loaders', () => {
  const proxy = ['forwarded','x-real-ip','x-forwarded-for','x-forwarded-host','x-forwarded-proto','x-forwarded-port']
  const headers = {host:'localhost',...Object.fromEntries(proxy.map(key=>[key,'untrusted']))}
  for (const key of proxy) assert.equal(transportOnly(key),true,key)
  for (const method of ['GET','HEAD']) {
    assert.equal(publicRead({method,headers}),true)
    for (const key of ['authorization','cookie','proxy-authorization','x-forwarded-user','x-forwarded-client-cert',
      'x-forwarded-email','x-forwarded-for-tenant','x-vessel-request-id','x-private','range','if-match','pragma'])
      assert.equal(publicRead({method,headers:{...headers,[key]:''}}),false,key)
  }
})
