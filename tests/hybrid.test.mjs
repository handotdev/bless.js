import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { splitPage } from '../packages/blessjs/src/split.mjs'
import { prerenderFiles, readBuild, writeNativeRoutes } from '../packages/blessjs/src/manifest.mjs'
import { publicRead } from '../packages/blessjs/src/cache.mjs'
import { staticStore } from '../packages/blessjs/src/assets.mjs'

function manifest() {
  return {
    version:1, id:'1234567890abcdef', dev:false, assets:[],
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

test('page metadata cannot inject file paths, types or response policy', () => {
  const m = manifest()
  Object.assign(m.prerendered[0].html, { file:'../secret', type:'text/plain', cache:'public' })
  m.routing = {trailingSlash:'always',redirects:[]}
  const [doc,nav] = prerenderFiles(m)
  assert.equal(doc.target,'/docs/caf%C3%A9/')
  assert.equal(doc.path,'html:'+doc.target)
  assert.equal(doc.file,'prerender/0.html')
  assert.equal(doc.compressed,'prerender/0.html.bless-gzip')
  assert.equal(doc.type,'text/html; charset=utf-8')
  assert.equal(nav.file,'prerender/0.json')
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
  assert.equal(load(old).pageFiles,undefined)
  for (const change of [
    m=>m.prerendered=null, m=>m.prerendered={}, m=>m.dev=true, m=>m.id='invalid',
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
  mkdirSync(join(dir,'prerender'))
  const check = () => {
    assert.throws(()=>writeNativeRoutes(join(dir,'routes.tsv'),dir,m),/differs from the build/)
    assert.throws(()=>staticStore(dir,m.pageFiles,true),/differs from the build/)
  }
  writeFileSync(join(dir,'prerender/0.html'),'truncated')
  check()
  writeFileSync(join(dir,'prerender/0.html'),Buffer.alloc(8192))
  writeFileSync(join(dir,'prerender/0.html.bless-gzip'),Buffer.alloc(128))
  writeFileSync(join(dir,'other'),Buffer.alloc(12))
  symlinkSync('../other',join(dir,'prerender/0.json'))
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
