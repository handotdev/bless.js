import test from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { splitPage } from '../packages/blessjs/src/split.mjs'
import { compiler, buildApp } from '../packages/blessjs/src/build.mjs'
import { describe } from '../packages/blessjs/src/explain.mjs'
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
  put('app/page.tsx',`import {No} from "../missing";export default ()=> <No/>`)
  await assert.rejects(buildApp(dir),/missing/)
  assert.deepEqual(describe(dir,'/'),after)
  assert.deepEqual(readdirSync(join(dir,'.bless')),['build'])
})
