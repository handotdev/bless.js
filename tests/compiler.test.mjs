import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync, symlinkSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { splitPage } from '../packages/blessjs/src/split.mjs'
import { compiler, buildApp } from '../packages/blessjs/src/build.mjs'
import { describe, formatExplanation } from '../packages/blessjs/src/explain.mjs'
import { outputRoot } from '../packages/blessjs/src/manifest.mjs'
import { publicOrigin } from '../packages/blessjs/src/origin.mjs'
import { devOutputs, refreshHistory } from '../packages/blessjs/src/dev-outputs.mjs'
import { root, text, digest, json } from './support.mjs'

function temp(t) {
  mkdirSync(join(root,'.work'), {recursive:true})
  const dir = mkdtempSync(join(root,'.work/compile-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const put = (file, contents) => {
    mkdirSync(dirname(join(dir,file)),{recursive:true})
    writeFileSync(join(dir,file),contents)
  }
  put('tsconfig.json', text('tests/fixture/tsconfig.json'))
  return {dir,put}
}

const sample = text('tests/fixture/app/page.tsx')
const marker = 'BLESS_PRIVATE_6c9a42_fixture'

test('refresh epochs change on a retired JS URL or a full history, never on CSS or consecutive reuse', ()=>{
  const graph=(...names)=>({outputs:Object.fromEntries(names.map(n=>[n,{}]))})
  const history=refreshHistory(3)
  const start=history.epoch
  for(const code of ['a.js','b.js','b.js','c.js'])
    assert.equal(history.reuses(graph(code,'shared.js',code==='b.js'?'a.css':'b.css')),false)
  assert.equal(history.epoch,start)
  assert.equal(history.reuses(graph('a.js','shared.js')),true)
  assert.equal(history.epoch,start+1)
  history.reset(graph('d.js','shared.js'))
  for(const code of ['e.js','f.js']) assert.equal(history.reuses(graph(code,'shared.js')),false)
  assert.equal(history.reuses(graph('g.js','shared.js')),true)
  assert.equal(history.epoch,start+2)
})

test('dev reuses one browser bootstrap and its React instances across edits and route activation', async t=>{
  const {dir,put}=temp(t)
  const compilerDev=compiler(dir,join(dir,'.bless/dev'),true)
  t.after(()=>compilerDev.dispose())
  const page=label=>`
    import { useState } from 'react'
    import { createPortal } from 'react-dom'
    import { createRoot } from 'react-dom/client'
    export { useState, createPortal, createRoot }
    export default function Page(){return <p>${label}</p>}
  `
  // More than 32 pages makes the compiler defer unvisited routes.
  for(let i=1;i<=32;i++) put('app/r'+i+'/page.tsx',page('route '+i))
  put('browser/package.json','{"type":"module"}')
  // Execute the actual emitted app modules with the bootstrap's dependency
  // contract. A bundled second copy would produce different function identities.
  const {default:React}=await import('react')
  const {default:ReactDOM}=await import('react-dom')
  const {default:ReactDOMClient}=await import('react-dom/client')
  const previous=globalThis.__blessRefresh
  globalThis.__blessRefresh={dependencies:{React,ReactDOM,ReactDOMClient},register(){}}
  t.after(()=>{
    if(previous===undefined) delete globalThis.__blessRefresh
    else globalThis.__blessRefresh=previous
  })
  const active=new Set()
  let boot
  async function verify(label){
    put('app/page.tsx',page(label))
    const build=await compilerDev.run(active)
    const file=url=>build.assets.find(a=>a.path===url).file
    const bytes=build.memory.browser.get(file(build.boot))
    assert.ok(bytes?.length)
    boot??=bytes
    assert.ok(bytes===boot,'The bootstrap byte object was rebuilt')
    for(const [name,body] of build.memory.browser) if(name.endsWith('.js')) put('browser/'+name,body)
    const check=async (route,expected)=>{
      assert.ok(route.js.includes(build.boot))
      const entry=file(route.browser.modules.at(-1))
      const app=await import(pathToFileURL(join(dir,'browser',entry)))
      assert.equal(app.default().props.children,expected)
      assert.equal(app.useState,React.useState)
      assert.equal(app.createPortal,ReactDOM.createPortal)
      assert.equal(app.createRoot,ReactDOMClient.createRoot)
    }
    await check(build.routes.find(r=>r.pattern==='/'),label)
    const extra=build.routes.find(r=>r.pattern==='/r1')
    if(active.has(extra.file)) await check(extra,'route 1')
    else assert.equal(extra.pending,true)
  }
  await verify('original')
  await verify('first edit')
  active.add('app/r1/page.tsx')
  await verify('first edit')
  await verify('second edit')
})

test('dev keeps loader policy and browser code together through activation, failure and undo', async t => {
  const { dir, put } = temp(t)
  const builder = compiler(dir, join(dir, '.bless/dev'), true)
  t.after(() => builder.dispose())
  const active = new Set()
  const home = (seconds, label) => `
    export const cache = {seconds: ${seconds}} as const
    export function load() { return { title: 'server-value-only' } }
    export default function Page() { return <p>{${label}}</p> }
  `
  for (let i = 0; i < 34; i++) put('app/r' + i + '/page.tsx', 'export default () => <p>more</p>')
  async function verify(seconds, label) {
    put('app/page.tsx', home(seconds, JSON.stringify(label)))
    const build = await builder.run(active, false)
    const page = build.routes.find(route => route.pattern === '/')
    assert.equal(page.loader, true)
    assert.equal(page.seconds, seconds)
    const bytes = build.memory.browser.get('client/' + page.browser.modules.at(-1).split('/').at(-1))
    assert.ok(Buffer.from(bytes).includes(label))
    assert.ok(!Buffer.from(bytes).includes('server-value-only'))
    build.memory.retire()
  }
  await verify(30, 'first')
  active.add('app/r0/page.tsx')
  await verify(30, 'first')
  put('app/page.tsx', home(90, 'process.env.PRIVATE_LABEL'))
  await assert.rejects(builder.run(active, false), /Server environment access/)
  await verify(30, 'first')
  active.add('app/r1/page.tsx')
  await verify(40, 'other')
  await verify(30, 'first')
})

test('dev watches physical workspace inputs by folder and limits direct watches', t => {
  const {dir}=temp(t)
  const pages = Array.from({length:130},(_,i)=>'app/home'+i+'.tsx')
  const inputs = Object.fromEntries([
    '../../packages/theme/base.css','../../packages/theme/print.svg?dark',
    '../shared/config.json','../shared/lib.ts','node_modules/react/index.js',
    '../node_modules/lib/index.js','bless-style:../../packages/theme/index.module.css',
    'vessel-widget:sample','../src/.vessel/tmp.ts','global.css', ...pages
  ].map(path=>[path,{}]))
  const result = {outputFiles:[],metafile:{inputs,outputs:{}}}
  const memory = devOutputs(dir,dir,[result,result])
  const folders = ['../../packages/theme','../shared']
  if (process.platform === 'linux') {
    // One parent watch survives replacements of all 130 pages.
    folders.push('app')
    assert.deepEqual([...memory.shared.get('app')],pages)
  }
  assert.deepEqual([...memory.shared.keys()],folders)
  assert.deepEqual([...memory.shared.get('../../packages/theme')],['../../packages/theme/base.css','../../packages/theme/print.svg'])
  assert.deepEqual([...memory.shared.get('../shared')],['../shared/config.json','../shared/lib.ts'])
  assert.equal(memory.direct.size,process.platform === 'darwin' ? 96 : 0)
  assert.deepEqual([...memory.rootInputs],['global.css'])
})

test('retiring a development build preserves shared and lazy dependencies for outstanding requests', t=>{
  const {dir}=temp(t)
  const references=new Map()
  const version=key=>{
    const files=[key,'shared']
    const graph = Object.fromEntries(files.map(f=>['server/'+f+'.mjs',{imports:[]}]))
    graph['server/'+key+'.mjs'].imports.push({path:'server/shared.mjs',kind:'dynamic-import'})
    const outputFiles=Object.keys(graph).map(path=>({path:join(dir,path),contents:'export default 1'}))
    const client={outputFiles:[],metafile:{inputs:{'app/page.tsx':{},'theme.css':{},'print.svg?dark':{}}}}
    const server={outputFiles,metafile:{inputs:{'record.json':{},'lib/read.ts':{}},outputs:graph}}
    return devOutputs(dir,dir,[client,server],undefined,references)
  }
  const old=version('first')
  assert.deepEqual([...old.rootInputs].sort(),['print.svg','record.json','theme.css'])
  old.activate()
  old.begin()
  old.prepare(['server/first.mjs'])
  const next=version('second')
  next.activate()
  old.retire()
  assert.equal(references.size,2)
  assert.ok(existsSync(join(dir,'server/first.mjs')))
  next.prepare(['server/second.mjs'])
  old.end()
  assert.deepEqual(readdirSync(join(dir,'server')).sort(),['second.mjs','shared.mjs'])
  next.retire()
  assert.deepEqual(readdirSync(join(dir,'server')),[])
  assert.equal(references.size,0)
})

test('reserved destructuring is diagnosed before a private value can become a public export', () => {
  for (const pattern of ['{ load }', '{ loader: load }', '{ nested: { load = () => 0 } }',
     '[, load]', '[...load]', '{ x, ...cache }', '{ cache }']) {
    const source = `export const ${pattern} = getPrivate("${marker}")\nexport default () => null`
    assert.throws(()=>splitPage(source,'app/page.tsx'),error=>{
      assert.match(error.message,/app\/page\.tsx:1:\d+ - Declare load and cache directly/)
      assert.match(error.message,/export const load/)
      assert.ok(!error.message.includes(marker))
      return true
    })
  }
  const alias = splitPage(`const read = () => "${marker}"; export { read as load }; export default () => null`)
  assert.deepEqual(alias.exports,['load'])
  assert.ok(!alias.code.includes(marker))
})

test('resolved siblings, symlinks, JSON imports and client side effects respect the server boundary', async t => {
  const {dir,put} = temp(t)
  const app = join(dir,'site')
  put('site/tsconfig.json',text('tests/fixture/tsconfig.json'))
  put('shared/db.server.ts',`export const title = "${marker}"`)
  put('shared/plain.ts','export const title = "safe"')
  put('site/app/page.tsx','import {title} from "../../shared/bridge"; export default () => <p>{title}</p>')
  put('shared/bridge.ts','export { title } from "./db.server"')
  const c = compiler(app,join(app,'.bless/test'))
  t.after(()=>c.dispose())
  await assert.rejects(c.run(),error=>{
    assert.match(error.message,/shared\/bridge\.ts:1:\d+/)
    assert.match(error.message,/app\/page.tsx → ..\/shared\/bridge.ts → .*db.server/)
    assert.match(error.message,/Move the import and its use into load/)
    assert.ok(!error.message.includes(marker))
    return true
  })
  put('shared/bridge.ts','export { title } from "./plain"')
  const result = await c.run()
  assert.ok(result.assets.every(f=>!text(join(app,'.bless/test',f.file)).includes(marker)))
  symlinkSync('db.server.ts', join(dir,'shared/alias.ts'))
  put('shared/bridge.ts','export { title } from "./alias"')
  await assert.rejects(c.run(),/belongs on the server|Server-only/)
  put('shared/secret.server.json',JSON.stringify({title:marker}))
  symlinkSync('secret.server.json', join(dir,'shared/data.json'))
  put('shared/bridge.ts','import data from "./data.json"; export const title = data.title')
  await assert.rejects(c.run(),/belongs on the server|Server-only/)
})

test('explain gives mode-specific guidance for a missing route without echoing the target', t => {
  const {dir,put} = temp(t)
  const manifest = dev => JSON.stringify({version:1,dev,routes:[],assets:[]})
  const missing = () => describe(dir,'/private-path?token=private-query')
  put('.bless/dev/manifest.json',manifest(true))
  assert.throws(missing, error => {
    assert.match(error.message,/page\.tsx or route\.ts.*dev server.*automatically/)
    assert.doesNotMatch(error.message,/build|private-path|private-query/)
    return true
  })
  put('.bless/build/manifest.json',manifest(false))
  assert.throws(missing, error => {
    assert.match(error.message,/npm run build.*production/)
    assert.doesNotMatch(error.message,/dev server|private-path|private-query/)
    return true
  })
})

test('explain and browser index select public files and API routes before a parameter', async t => {
  const {dir,put} = temp(t)
  put('public/mark.svg','<svg/>')
  put('app/[slug]/page.tsx','export const load = () => 42; export default () => <h1>Page</h1>')
  put('app/check/route.ts','export const GET = () => new Response("ok")')
  // Keep a browser index while the dynamic page qualifies for HTML.
  put('app/counter/page.tsx','export default () => <button onClick={()=>alert(1)}>Open</button>')
  const folder = join(dir,'.bless/build')
  const c = compiler(dir,folder)
  t.after(()=>c.dispose())
  const manifest = await c.run()
  const facts = describe(dir,'/mark.svg?rev=2')
  assert.equal(facts.build.file,'public/mark.svg')
  assert.equal(facts.build.loader,false)
  assert.equal(facts.build.asset.bytes,6)
  assert.equal(facts.observed,null)
  assert.match(formatExplanation(facts),/STATIC FILE/)
  assert.equal(describe(dir,'/check').build.kind,'api')
  assert.equal(describe(dir,'/page').build.loader,true)
  const entries = json(join(folder,manifest.assets.find(a=>a.path===manifest.index).file))
  assert.deepEqual(entries.filter(r=>!r.modules).map(r=>r.pattern).sort(),['/check','/mark.svg'])
  assert.ok(entries.every(r=>!r.css && !r.id))
  assert.ok(!JSON.stringify(entries).includes('route.ts'))
})

test('output roots reject symlinks even if a target does not exist', t => {
  const {dir} = temp(t)
  for (const name of ['.bless','.bless/dev','.bless/build']) {
    mkdirSync(dirname(join(dir,name)),{recursive:true})
    const path = join(dir,name)
    symlinkSync(join(dir,'outside'),path,'dir')
    assert.throws(()=>outputRoot(dir,name.endsWith('dev') ? 'dev' : 'build'),/symlink/)
    assert.ok(!existsSync(join(dir,'outside')))
    rmSync(path)
  }
})

test('deployments can pin one canonical origin and reject URLs with extra parts', () => {
  assert.equal(publicOrigin(undefined),undefined)
  assert.equal(publicOrigin('https://RECORDS.example:443/'),'https://records.example')
  assert.equal(publicOrigin('http://[::1]:1234'),'http://[::1]:1234')
  for (const value of ['', 'example.org','https://host/a','https://host?','https://host#frag','https://user@host',
    'file:///a','https://example.com:66000','http://example.com\\bad','https://example.com extra'])
    assert.throws(()=>publicOrigin(value),/BLESS_ORIGIN must/)
})

test('the exact typed page from the brief stays executable', () => {
  assert.equal(digest('tests/fixture/app/page.tsx'), 'fb2f610021b091a931e1833b01fb0aa335b53b6f5ff5f0ae3d228060f7238d39')
  if (existsSync('.work/BLESS-OVERNIGHT.md')) assert.equal(sample, text('.work/BLESS-OVERNIGHT.md').split('```tsx\n')[1].split('```')[0])
  const result = splitPage(sample)
  assert.deepEqual(result.exports,['load'])
  assert.doesNotMatch(result.code,/catalog\.server|function load|listRecords/)
  assert.match(result.code,/useState/)
  assert.equal(result.code.split('\n').length,sample.split('\n').length)
})

test('split uses lexical scope, follows aliases and removes private transitive initializers', () => {
  const result = splitPage(`
    import type { Info } from './catalog.server'
    import { find as query, shared } from './local'
    import './instrumentation'
    const privateInit = query('BLESS_SYNTHETIC')
    const common = () => shared()
    const get = () => [privateInit, common(), import('./db.server')]
    export { get as load }
    export default function Page() { const query = () => 4; return <p>{common()+query()}</p> }
  `)
  assert.doesNotMatch(result.code, /find as query|BLESS_SYNTHETIC|db\.server|privateInit|as load/)
  assert.match(result.code, /import \{ shared \}/)
  assert.match(result.code, /const query = \(\) => 4/)
  assert.match(result.code, /instrumentation/)
  assert.match(result.code, /import type/)
})

test('static path generation and opt-in flags stay on the server', () => {
  const split = splitPage(`
    import { paths } from './content.server'
    const build = () => paths().map(slug => ({ slug }))
    export { build as generateStaticParams }
    export const prerender = true, title = "Posts"
    export default function Page() { return <h1>{title}</h1> }
  `)
  assert.deepEqual(split.exports, ['generateStaticParams', 'prerender'])
  assert.doesNotMatch(split.code, /paths|content\.server|build|prerender|generateStaticParams/)
  assert.match(split.code, /export const title/)
  const direct = splitPage("export { prerender, generateStaticParams } from './posts.server'; export default () => null")
  assert.doesNotMatch(direct.code, /posts\.server|prerender|generateStaticParams/)
  assert.throws(() => splitPage('export const generateStaticParams = () => []; export default () => generateStaticParams()'), /browser expression/)
})

test('aliases, mixed declarations, named re-export and side-effect imports have explicit behavior', () => {
  assert.doesNotMatch(splitPage("export {read as load} from './catalog.server'; export default ()=>null").code, /catalog|load/)
  const mixed = splitPage(`
    import db, { local, read } from './mix'
    export const load = async () => db(read()), title = 'A'
    export default function Page() { return local(title) }
  `)
  assert.match(mixed.code,/import \{ local \}/)
  assert.doesNotMatch(mixed.code,/\bdb\b|\bread\b|load/)
  assert.match(mixed.code,/export const title/)
  assert.throws(()=>splitPage('export * from "./mod"; export default ()=>null'), /export \*/)
  assert.throws(()=>splitPage('export function load(){return 1}; export default function Page(){return load()}'), /browser expression uses load/)
  assert.throws(()=>splitPage('export function load(){return 1}; export default function Page(){return <h2>{load as any}<\/h2>}'), /browser expression uses load/)
  assert.throws(()=>splitPage('export const cache = {seconds: 0};export default ()=>null'), /1 to 86400/)
  assert.throws(()=>splitPage('export const cache = {seconds: 10};export default ()=>null'), /needs an exported load/)
  assert.throws(()=>splitPage('export function cache(){};export default ()=>null'), /Declare export const cache/)
  assert.throws(()=>splitPage('export class load{};export default ()=>null'), /exported load function/)
  assert.throws(()=>splitPage('export enum load { bad };export default ()=>null'), /exported load function/)
  assert.throws(()=>splitPage('export namespace cache { export const seconds=30 }'), /literal cache policy/)
  assert.throws(()=>splitPage('enum Rating { Live = 2 }; export { Rating as load }'), /Bind load to a local function/)
})

test('TypeScript runtime expressions keep shared bindings and erase loader-only initializers', () => {
  for (const [decl, read] of [
    ['enum Rating { stars = score() }', 'Rating.stars'],
    ['namespace Rating { export const stars = score() }', 'Rating.stars'],
    ['class Rating { constructor(public stars = score()) {} }', 'new Rating().stars'],
  ]) {
    const {code}=splitPage(`import {score} from "../lib/shared"
      ${decl}
      export function load(){return score()}
      export default function Page(){return <p>{${read}}</p>}`)
    assert.match(code,/import \{score\}/,decl)
    assert.doesNotMatch(code,/function load/)
  }
  for (const declaration of [
    'enum Rating { stars = score() }',
    'class Rating { constructor(public stars = score()) {} }'
  ]) {
    const {code}=splitPage(`const score = initialize("${marker}")
      export function load(){${declaration}; return Rating}
      export default function Page(){return null}`)
    assert.ok(!code.includes(marker),declaration)
  }
  const typeOnly=splitPage(`const score = initialize("${marker}")
    export function load(){return score()}
    class Rating { constructor(public stars: ReturnType<typeof score>) {} }
    export default function Page(){return <p>{new Rating(4).stars}</p>}`)
  assert.ok(!typeOnly.code.includes(marker))
})

test('private modules used in executable TypeScript are refused at the import', async t=>{
  const {dir,put}=temp(t)
  put('lib/score.server.ts',`export function score(){return "${marker}".length}`)
  const c=compiler(dir,join(dir,'.bless/test'))
  t.after(()=>c.dispose())
  for (const [decl, read] of [
    ['enum Rating { stars = score() }', 'Rating.stars'],
    ['namespace Rating { export const stars = score() }', 'Rating.stars'],
    ['class Rating { constructor(public stars = score()) {} }', 'new Rating().stars'],
  ]) {
    put('app/page.tsx',`import {score} from "../lib/score.server"
      ${decl}
      export function load(){return score()}
      export default function Page(){return <p>{${read}}</p>}`)
    await assert.rejects(c.run(),error=>{
      assert.match(error.message,/app\/page\.tsx:1:\d+/)
      assert.match(error.message,/Server-only dependency.*score\.server.*load\(\)/)
      assert.ok(!error.message.includes(marker))
      return true
    })
  }
})

test('client module graph catches transitive .server access with file, source position, chain and repair', async t => {
  const {dir,put} = temp(t)
  put('app/page.tsx',`import {problem} from "../lib/bridge"; export default function Page(){ return <p>{problem()}</p> }`)
  put('lib/bridge.ts',`export { find as problem } from "./catalog.server"`)
  put('lib/catalog.server.ts',`export function find(){return "${marker}"}`)
  const c = compiler(dir,join(dir,'.bless/test'))
  t.after(()=>c.dispose())
  await assert.rejects(c.run(),error=>{
    assert.match(error.message,/lib\/bridge\.ts:1:\d+/)
    assert.match(error.message,/app\/page.tsx → lib\/bridge.ts → .*catalog\.server/)
    assert.match(error.message,/load\(\)/)
    assert.ok(!error.message.includes(marker))
    return true
  })
  put('app/page.tsx',`import "../lib/catalog.server"; export default ()=>null`)
  await assert.rejects(c.run(),/Server-only dependency/)
  put('app/page.tsx',`export default function Page(){return <button onClick={()=>import('../lib/catalog.server')}>bad</button>}`)
  await assert.rejects(c.run(),/Server-only dependency/)
  put('app/page.tsx',`import {readFileSync} from 'node:fs'; export default ()=>readFileSync("private")`)
  await assert.rejects(c.run(),/Server-only dependency/)
})

test('browser split precedes resolution of TS paths, server re-exports and dynamic imports', async t => {
  const {dir,put} = temp(t)
  const config = json('tests/fixture/tsconfig.json')
  config.compilerOptions.paths = { '@catalog/*': ['./lib/*'] }
  put('tsconfig.json', JSON.stringify(config))
  put('lib/catalog.server.ts',`import {basename} from "node:path"; export const find = () => basename("${marker}")`)
  put('lib/logic.server.ts',`export async function read(){return (await import('@catalog/catalog.server')).find()}`)
  put('lib/side.ts',`Object.defineProperty(globalThis,'appSideEffect',{value:"SIDE_EFFECT_PRESERVED",configurable:true})`)
  put('app/page.tsx',`import '@catalog/side';export {read as load} from '@catalog/logic.server'; export default function Page(){return <p>Public</p>}`)
  const out = join(dir,'.bless/build')
  const c = compiler(dir,out)
  t.after(()=>c.dispose())
  const result = await c.run()
  const page = result.routes[0]
  assert.deepEqual(page.serverOnly,['lib/catalog.server.ts','lib/logic.server.ts'])
  const m = await import(pathToFileURL(join(out,page.server.at(-1))))
  assert.equal(await m.load(),marker)
  const delivered = result.assets.map(a=>readFileSync(join(out,a.file),'utf8')).join('\n')
  assert.ok(delivered.includes('SIDE_EFFECT_PRESERVED'))
  assert.ok(!delivered.includes(marker))
  assert.doesNotMatch(delivered,/catalog\.server|logic\.server|node:path|sourcesContent/)
  put('app/page.tsx',`import {find} from '@catalog/catalog.server';export default function Page(){return <p>{find()}</p>}`)
  await assert.rejects(c.run(),/Server-only dependency/)
})

test('strict types reject a misspelled parameter, a removed field and an impossible assignment', t => {
  const {dir,put} = temp(t)
  put('app/records/[slug]/page.tsx',`
    import type { PageProps, LoadContext } from "blessjs"
    export async function load({params}:LoadContext<"slug">) {
      const missing = params.sulg
      return { title: params.slug }
    }
    export default function Page({data}:PageProps<typeof load>) {
      const value: number = data.title
      return <p>{data.removedField}</p>
    }
  `)
  const result = spawnSync(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'--pretty','false','-p',dir],{encoding:'utf8'})
  assert.notEqual(result.status,0)
  assert.match(result.stdout,/sulg.*does not exist/)
  assert.match(result.stdout,/removedField.*does not exist/)
  assert.match(result.stdout,/string.*not assignable.*number/)
  assert.equal(result.stdout.match(/error TS/g)?.length,3)
})

test('explain follows real imports and policy edits while a failed build retains the previous output', async t => {
  const {dir,put} = temp(t)
  put('lib/query.server.ts',`export const query = () => 1`)
  put('app/page.tsx',`import {query} from "../lib/query.server";export async function load(){return query()} export default function Page(){return <p>ok</p>}`)
  await buildApp(dir)
  const before = describe(dir, '/')
  assert.equal(before.observed,null)
  assert.equal(before.build.cache.seconds,null)
  assert.deepEqual(before.build.serverOnly,['lib/query.server.ts'])
  put('lib/feature.ts',`export const copy = "${Array.from({length:180},(_,i)=>'track'+i).join('-')}"`)
  put('app/page.tsx',`import {query} from "../lib/query.server";import {copy} from "../lib/feature";export const cache={seconds:23} as const;export async function load(){return query()} export default function Page(){return <p>{copy}</p>}`)
  await buildApp(dir)
  const after = describe(dir, '/')
  assert.equal(after.build.cache.seconds,23)
  assert.notEqual(after.build.id,before.build.id)
  assert.ok(after.build.browser.gzipBytes > before.build.browser.gzipBytes)
  assert.equal(after.build.browser.contributors[0].file,'lib/feature.ts')
  assert.equal(after.build.browser.change.from,before.build.id)
  assert.equal(after.build.browser.change.gzipDeltaBytes,after.build.browser.gzipBytes-before.build.browser.gzipBytes)
  assert.deepEqual(after.build.browser.change.largestIncrease.chain,['app/page.tsx','lib/feature.ts'])
  assert.match(formatExplanation(after),/Grew.*page\.tsx → lib\/feature\.ts/)
  assert.ok(after.build.browser.index.bytes > 0)
  put('app/page.tsx',`import {No} from "../missing";export default ()=> <No/>`)
  await assert.rejects(buildApp(dir),/missing/)
  assert.deepEqual(describe(dir,'/'),after)
  assert.deepEqual(readdirSync(join(dir,'.bless')),['build'])
})
