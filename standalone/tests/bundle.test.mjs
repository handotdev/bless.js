import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import { buildApp } from '../../packages/blessjs/src/build.mjs'
import { bundle, diagnoseBundle } from '../../packages/blessjs/src/standalone/bundle.mjs'
import { inspectSource } from '../../packages/blessjs/src/standalone/compiler-inputs.mjs'

const repo = resolve(import.meta.dirname,'../..')

function project(t) {
  const work = join(repo,'.work')
  mkdirSync(work,{recursive:true})
  const root = mkdtempSync(join(work,'bundle test é-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  function write(file,text) {
    const path = join(root,file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,text)
  }
  const ts = JSON.parse(readFileSync(join(repo,'tests/fixture/tsconfig.json'),'utf8'))
  ts.compilerOptions.paths = { '@project/*':['./lib/*'] }
  write('tsconfig.json',JSON.stringify(ts))
  write('package.json','{"name":"standalone-bundle-test","type":"module"}')
  return {root,write}
}

// Isolate the real bootstrap and renderer from Node's globals. The native
// executable and network transport have their own tests in this directory.
function runtime(source, manifest) {
  const events = [], responses = new Map()
  const sandbox = {
    __blessNative:{
      pid:1, platform:'linux', arch:'arm64', cwd:()=>'/app', now:()=>performance.now(), log:value=>events.push(value),
      env:key=>key === 'BLESS_COMPILE_CHECK' ? 'arrival' : undefined,
      encode:value=>new TextEncoder().encode(value), decode:value=>new TextDecoder().decode(value),
      timer:()=>0, cancelTimer(){},
      respond(id,status,headers,body) { responses.set(id,{status,headers,body}) }
    }
  }
  runInNewContext(source,sandbox)
  assert.equal(typeof sandbox.require,'undefined')
  let n = 0
  async function request(path,headers = []) {
    const route = manifest.routes.find(r=>r.pattern === path)
    const id = ++n
    await sandbox.__blessDispatch(id,route.id,'GET',path,headers,null)
    const result = responses.get(id)
    assert.equal(result?.status,200,String(result?.body))
    return result
  }
  return {events,request}
}

test('typed server graph, lazy modules, conditional exports, npm, CSS and literal data work together',async t=>{
  const {root,write} = project(t)
  const sample = 'Crème Ω\n雪'
  write('data/Side A 雪.txt',sample)
  write('data/other.txt','unrelated-private-data')
  write('lib/npm.d.ts','declare module "jsesc" { export default function escape(input:string, options:{json:boolean}):string }')
  write('app/layout.tsx',`
    import type { ReactNode } from "react"
    import "./base.css"
    console.log("outer")
    export default function Layout({children}:{children:ReactNode}) {return <section>{children}</section>}`)
  write('app/base.css','section { color: green }')
  write('app/page.tsx',`
    console.log("index")
    export default function Page() {return <main>Welcome</main>}`)
  write('app/album/layout.tsx',`
    import type { ReactNode } from "react"
    console.log("inner")
    export default function Layout({children}:{children:ReactNode}) {return <article>{children}</article>}`)
  write('app/album/view.module.css','.panel { font-weight: bold }')
  write('app/album/page.tsx',`
    import { useState } from "react"
    import type { PageProps } from "blessjs"
    import view from "./view.module.css"
    import { lookup } from "@project/data.server"
    console.log("album")
    export async function load() {return lookup()}
    export default function Album({data}:PageProps<typeof load>) {
      const [taps] = useState(3)
      return <main className={view.panel}>{data.name + " " + taps}</main>
    }`)
  write('app/api/route.ts',`
    import { lookup } from "@project/data.server"
    export async function GET() {return Response.json(await lookup())}`)
  write('lib/data.server.ts',`
    import { readFile as text } from "node:fs/promises"
    import { dirname } from "path"
    const marker = "SERVER_GRAPH_SENTINEL"
    let hits = 0
    export async function lookup() {
      const formatter = await import("./format.server")
      const value = await text("./data/Side A 雪.txt", "utf-8")
      if (!process.env.BLESS_COMPILE_CHECK) throw Error(marker)
      return {
        hits: ++hits, name: formatter.format(value),
        env: process.env.BLESS_COMPILE_CHECK, mode: process.env.NODE_ENV, directory: dirname("lib/a")
      }
    }`)
  write('lib/format.server.ts',`
    import dual from "@test/dual"
    import escape from "jsesc"
    console.log("formatter")
    export function format(value:string) {return dual + escape(value, {json:true})}`)
  // Conditional exports make the wrong platform fail with a forbidden import.
  write('node_modules/@test/dual/package.json',JSON.stringify({
    name:'@test/dual', version:'1.0.0', license:'MIT',
    exports:{types:'./api.d.ts',node:'./node.cjs','edge-light':'./portable.mjs',default:'./other.mjs'}
  }))
  write('node_modules/@test/dual/LICENSE','Example notice')
  write('node_modules/@test/dual/api.d.ts','declare const prefix:string; export default prefix')
  write('node_modules/@test/dual/node.cjs','module.exports = require("node:child_process")')
  write('node_modules/@test/dual/other.mjs','export default "wrong platform"')
  write('node_modules/@test/dual/portable.mjs','import title from "./title.cjs"; export default "edge:" + title')
  write('node_modules/@test/dual/title.cjs','module.exports = require("./title.json").name')
  write('node_modules/@test/dual/title.json','{"name":"record:"}')

  const {manifest} = await buildApp(root)
  const saved = process.env.BLESS_COMPILE_CHECK
  process.env.BLESS_COMPILE_CHECK = 'private-setting-on-compiler'
  let compiled
  try { compiled = await bundle(root,manifest) }
  finally {
    if (saved === undefined) delete process.env.BLESS_COMPILE_CHECK
    else process.env.BLESS_COMPILE_CHECK = saved
  }
  const {source,inputs,notices} = compiled
  assert.equal((await bundle(root,manifest)).source === source,true,'repeat links should be byte-identical')
  assert.equal(source.includes(repo),false)
  assert.equal(source.includes('private-setting-on-compiler'),false)
  assert.equal(source.includes('unrelated-private-data'),false)
  assert.equal(source.includes('SERVER_GRAPH_SENTINEL'),true)
  assert.deepEqual(inputs.filter(i=>i.kind === 'text'),[{path:'./data/Side A 雪.txt',bytes:Buffer.byteLength(sample),kind:'text'}])
  for (const path of ['lib/format.server.ts','node_modules/@test/dual/title.cjs','node_modules/jsesc/jsesc.js'])
    assert.equal(inputs.some(input=>input.path === path && input.bytes > 0),true,path)
  for (const name of ['react','react-dom','scheduler','jsesc','@test/dual'])
    assert.ok(notices.find(n=>n.name === name && n.text && n.version),name)
  assert.equal(notices.find(n=>n.name === '@test/dual').text,'Example notice')
  const assets = manifest.assets.map(asset=>readFileSync(join(root,'.bless/build',asset.file),'utf8')).join('')
  assert.doesNotMatch(assets,/SERVER_GRAPH_SENTINEL|unrelated-private-data|Side A 雪|node:fs\/promises|edge:record:/)
  // Remove app-local inputs before execution. No runtime module loader or file
  // reads can rescue an incomplete link.
  rmSync(root,{recursive:true})
  const {request,events} = runtime(source,manifest)
  assert.deepEqual(events,[])
  assert.match((await request('/')).body,/<section><main>Welcome<\/main><\/section>/)
  assert.deepEqual(events,['outer','index'])
  const page = await request('/album')
  assert.deepEqual(events,['outer','index','inner','album','formatter'])
  const name = page.body.match(/<section><article><main class="([^"]+)">/)[1]
  assert.ok(assets.includes('.'+name))
  const data = JSON.parse(page.body.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1]).data
  assert.deepEqual(data,{
    hits:1, name:'edge:record:"Cr\\u00E8me \\u03A9\\n\\u96EA"', env:'arrival', mode:'production', directory:'lib'
  })
  const navigation = await request('/album',[['accept','application/vnd.bless+json']])
  assert.deepEqual(JSON.parse(navigation.body).data,{...data,hits:2})
  const api = await request('/api')
  const text = typeof api.body === 'string' ? api.body : new TextDecoder().decode(api.body)
  assert.deepEqual(JSON.parse(text),{...data,hits:3})
  assert.deepEqual(events,['outer','index','inner','album','formatter'])
})

test('strict typing and browser isolation fail before a server package can be linked',async t=>{
  const {root,write} = project(t)
  write('app/page.tsx','const label:string=7; export default function Page(){return <main>{label}</main>}')
  await assert.rejects(buildApp(root),/Type check failed[\s\S]*app\/page\.tsx.*TS2322/)
  write('lib/private.server.ts','export const text = "private"')
  write('app/page.tsx','import { text } from "../lib/private.server"; export default function Page(){return <main>{text}</main>}')
  await assert.rejects(buildApp(root),/Server-only dependency reached browser code.*private\.server/)
})

test('transitive incompatibilities name the page and dependency, then accept a repaired build',async t=>{
  const {root,write} = project(t)
  write('app/page.tsx',`
    import { read } from "@project/reader.server"
    export async function load(){return read()}
    export default function Page(){return <main>repaired</main>}`)
  write('lib/reader.server.ts','export { read } from "incompatible"')
  write('node_modules/incompatible/package.json','{"name":"incompatible","version":"1.0.0","main":"index.js","types":"index.d.ts"}')
  write('node_modules/incompatible/index.d.ts','export function read(): string')
  write('node_modules/incompatible/index.js','const cp = require("node:child_process"); exports.read = () => String(cp)')
  const {manifest} = await buildApp(root)
  await assert.rejects(bundle(root,manifest),error=>{
    assert.match(error.message,/app\/page.tsx → lib\/reader.server.ts → node_modules\/incompatible\/index.js/)
    assert.match(error.message,/Unsupported Node import "node:child_process"/)
    assert.match(error.message,/bless build and bless start\. Both HTTP listeners run app code in Node\.js\./)
    assert.equal(error.message.includes(root),false)
    return true
  })
  for (const [source,reason] of [
    ['module.exports = require("./native.node")',/Native addon.*native\.node/],
    ['exports.read = id => require(id)',/dynamic module path/],
    ['exports.read = id => import("./format/" + id + ".js")',/dynamic module path/],
    ['exports.read = () => require.resolve("jsesc")',/require\.resolve/],
    ['exports.read = () => module.require("anything")',/module\.require/],
    ['exports.read = () => process.chdir("x")',/Unsupported process\.chdir/],
    ['exports.read = () => Buffer.transcode("x")',/Unsupported Buffer\.transcode/],
    ['try { require("missing-optional-package") } catch {}',/Could not resolve "missing-optional-package"/],
    ['import { createHash } from "node:crypto"; export const read = createHash',/Unsupported createHash.*node:crypto.*randomBytes/],
    ['import * as fs from "node:fs"; export const read = fs["readFileSync"]',/namespace import.*node:fs/],
    ['import {readFile} from "node:fs/promises"; export const read = () => readFile("lib/key.txt","utf8")',/Only project code/],
    ['exports.read = () => require("fs")',/named ESM import.*"fs"/],
    ['exports.read = () => __dirname',/Unsupported __dirname/],
    ['exports.read = () => import.meta.url',/import\.meta/]
  ]) {
    write('node_modules/incompatible/index.js',source)
    const message = await diagnoseBundle(root)
    assert.match(message,/app\/page.tsx → lib\/reader.server.ts → node_modules\/incompatible\/index.js/)
    assert.match(message,reason)
  }
  write('node_modules/incompatible/index.js','exports.read = () => "repaired"')
  const fixed = await bundle(root,manifest)
  const {request} = runtime(fixed.source,manifest)
  assert.equal(JSON.parse((await request('/',[['accept','application/vnd.bless+json']])).body).data,'repaired')
})

test('only explicit regular UTF-8 data is eligible for literal reads',t=>{
  const {root,write} = project(t)
  write('lib/source.txt','safe')
  write('lib/.hidden.txt','secret')
  write('lib/broken.txt',Buffer.from([0xff]))
  write('lib/large.txt',Buffer.alloc(4*1024*1024+1))
  write('lib/folder/source.txt','wrapped')
  symlinkSync('source.txt',join(root,'lib/link.txt'))
  symlinkSync('folder',join(root,'lib/linked'))
  const inputs = new Map()
  const check = body=>inspectSource(root,join(root,'lib/read.server.ts'),body,inputs)
  const run = args=>check(`import { readFile as get } from "node:fs/promises"; export const read=()=>get(${args})`)
  for (const name of ['../lib/source.txt','lib/../lib/source.txt','lib//source.txt','lib/.hidden.txt',
    '/etc/example.txt','lib/node_modules/a.txt','lib/unknown.bin','outside/source.txt','lib\\file.txt'])
    assert.throws(()=>run(`${JSON.stringify(name)}, "utf8"`),/Cannot package/)
  for (const name of ['lib/missing.txt','lib/link.txt','lib/linked/source.txt','lib/source.txt/file.txt'])
    assert.throws(()=>run(`"${name}", "utf8"`),/Missing or symlinked/)
  assert.throws(()=>run('"lib/broken.txt", "utf8"'),/Cannot read.*UTF-8/)
  assert.throws(()=>run('"lib/large.txt", "utf8"'),/4 MiB/)
  for (const args of ['"lib/source.txt", "base64"','path, "utf8"','"lib/source.txt"','"lib/" + name, "utf8"'])
    assert.throws(()=>run(args),/two literal strings/)
  assert.throws(()=>check('import {readFile} from "fs/promises"; export const indirect = readFile'),/two literal strings/)
  assert.throws(()=>check('export {readFile} from "node:fs/promises"'),/directly/)
  check('import type { readFile } from "node:fs/promises"')
  assert.equal(inputs.size,0)
  run('"lib/source.txt", "utf8"')
  assert.deepEqual([...inputs],[['lib/source.txt','safe']])
})


test('CommonJS defaults and named ESM imports agree inside an isolated app',async t=>{
  const {root,write} = project(t)
  write('app/page.tsx',`export default function Page() { return <main>portable</main> }`)
  write('app/data/route.ts',`
    import path, { join, posix, format } from 'node:path'
    import { Buffer as Bytes } from 'node:buffer'
    import { strictEqual } from 'node:assert/strict'
    import { StringDecoder } from 'node:string_decoder'
    import { EventEmitter, once } from 'node:events'
    import { promisify, types } from 'node:util'
    import { URL } from 'node:url'
    import { nextTick } from 'node:process'
    import bridge from 'portable-test'
    export async function GET() {
      const emitter = new EventEmitter()
      const pending = once(emitter,'message')
      nextTick(()=>emitter.emit('message','done'))
      const value = Bytes.from('café 雪 🎧')
      const decoder = new StringDecoder('utf8')
      const text = decoder.write(value.subarray(0,4)) + decoder.end(value.subarray(4))
      const result = await promisify((cb:(err:null,value:number)=>void)=>cb(null,7))()
      strictEqual(Bytes.from(value.toString('base64url'),'base64url').toString(),text)
      return Response.json({
        text, event:(await pending)[0], result, bytes:types.isUint8Array(value),
        url:new URL('/data','https://test.invalid').pathname, os:process.platform,
        paths:[join('a','../b'),path.resolve('x'),posix.basename('/x/b.txt','.txt'),format({name:'z',ext:'tsx'})],
        other:bridge()
      })
    }`)
  write('node_modules/portable-test/package.json',JSON.stringify({name:'portable-test',version:'1.0.0',main:'index.cjs',types:'index.d.ts'}))
  write('node_modules/portable-test/index.d.ts','declare function bridge():string; export default bridge')
  write('node_modules/portable-test/index.cjs',`
    const assert=require('node:assert/strict')
    const Events=require('events')
    const path=require('path/posix')
    const utils=require('util')
    const {Buffer}=require('buffer')
    const {StringDecoder}=require('string_decoder')
    module.exports=()=>{
      const e=new Events()
      assert(e instanceof Events.EventEmitter)
      assert.deepStrictEqual([1,2],[1,2])
      assert.throws(()=>assert.equal(1,'1'))
      const bytes=Buffer.from('Å')
      return utils.format('%s-%d-%s',path.extname('x.txt'),bytes.length,new StringDecoder().end(bytes))
    }`)
  const {manifest}=await buildApp(root)
  const {source,notices}=await bundle(root,manifest)
  for(const name of ['buffer','path-browserify','string_decoder','util','events','assert'])
    assert.ok(notices.find(n=>n.name===name && n.version && n.text),name)
  const {request}=runtime(source,manifest)
  assert.deepEqual(JSON.parse((await request('/data')).body),{
    text:'café 雪 🎧', event:'done',result:7,bytes:true,url:'/data',os:'linux',paths:['b','/app/x','b','z.tsx'],other:'.txt-2-Å'
  })
})

test('unsupported builtin members are diagnosed for each static syntax',()=>{
  for(const source of [
    'import path from "path"; path.win32.join("a")',
    'import * as path from "node:path"; path.win32',
    'const {win32}=require("path")',
    'const path=require("node:path"); path.win32',
    'require("node:path").win32'
  ])assert.throws(()=>inspectSource('/root','/root/module.js',source,new Map()),/Unsupported win32 import/)
})
