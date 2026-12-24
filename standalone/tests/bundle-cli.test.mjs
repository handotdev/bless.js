import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { launch } from './service.mjs'

const repo = resolve(import.meta.dirname,'../..')
const cli = join(repo,'packages/blessjs/bin/bless.mjs')
const platform = process.platform+'-'+process.arch
const host = join(dirname(cli),'standalone',platform,'bless')
const hash = bytes=>createHash('sha256').update(bytes).digest('hex')

test('CLI preserves a runnable release across incompatible packages, native addons and type errors, then replaces it on repair',{
  skip:existsSync(host) ? false : `Build the local ${platform} host with standalone/native/build.sh first.`
},async t=>{
  const work = join(repo,'.work')
  mkdirSync(work,{recursive:true})
  const cwd = mkdtempSync(join(work,'standalone release Ω-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  const write = (file,contents)=>{
    const path = join(cwd,file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,contents)
  }
  const executable = join(cwd,'dist/listening-room')
  const reader = 'export { read } from "@fixture/reader"'
  const dependency = 'node_modules/@fixture/reader/'
  write('package.json','{"name":"@fixture/listening-room","type":"module","private":true}')
  write('tsconfig.json',readFileSync(join(repo,'tests/fixture/tsconfig.json')))
  write('app/page.tsx',`
    import type { PageProps } from "blessjs"
    import { read } from "../lib/reader.server"
    export async function load() { return { title: read() } }
    export default function Page({ data }: PageProps<typeof load>) { return <main>{data.title}</main> }`)
  write('lib/reader.server.ts',reader)
  write(dependency+'package.json','{"name":"@fixture/reader","version":"1.0.0","main":"index.cjs","types":"index.d.ts"}')
  write(dependency+'index.d.ts','export function read():string')
  write(dependency+'index.cjs','exports.read = () => "first-typed-release"')

  function build(success) {
    const result = spawnSync(process.execPath,[cli,'build','--standalone'],{
      cwd,encoding:'utf8',timeout:90000,
      env:{PATH:process.env.PATH,HOME:cwd,LANG:'en_US.UTF-8',NO_COLOR:'1'}
    })
    assert.ifError(result.error)
    assert.equal(result.status,success ? 0 : 1,result.stderr || result.stdout)
    return result.stdout+result.stderr
  }
  function checkFile() {
    assert.deepEqual(readdirSync(join(cwd,'dist')),['listening-room'])
    const version = spawnSync(executable,['--version'],{cwd,env:{PATH:''},timeout:5000,encoding:'utf8'})
    assert.ifError(version.error)
    assert.equal(version.status,0,version.stderr)
    return hash(readFileSync(executable))
  }
  function report() {
    const info = JSON.parse(readFileSync(join(cwd,'.bless/build/standalone.json'),'utf8'))
    assert.equal(info.output,'dist/listening-room')
    assert.equal(info.sha256,checkFile())
    return info.sha256
  }

  async function verifyPage(value) {
    const server=await launch(executable,{cwd:work})
    try {
      const r=await server.get('/?after=build')
      assert.equal(r.status,200)
      assert((await r.text()).includes('<main>'+value+'</main>'))
    } finally { await server.stop() }
  }

  const first = build(true)
  assert.match(first,/dist\/listening-room/)
  assert.match(first,/· 1 route ·/)
  assert.doesNotMatch(first,/SQLite ·/)
  const original = report()
  write(dependency+'index.cjs','const cp = require("node:child_process"); exports.read = () => String(cp)')
  const unsupported = build(false)
  assert.match(unsupported,/app\/page.tsx → lib\/reader.server.ts → node_modules\/@fixture\/reader\/index.cjs/)
  assert.match(unsupported,/Unsupported Node import "node:child_process"/)
  assert.match(unsupported,/bless build and bless start --engine node/)
  assert.equal(report(),original)

  write(dependency+'index.cjs','exports.read = () => "repaired-typed-release"')
  write('lib/bindings.node','Deliberate extension-only fixture, never a loadable binary')
  write('lib/native.d.ts','declare module "*.node" { export const title: string }')
  write('lib/reader.server.ts','import { title } from "./bindings.node"; export const read = () => title')
  const native = build(false)
  assert.match(native,/app\/page.tsx → lib\/reader.server.ts.*Native addon ".*bindings\.node"/)
  assert.match(native,/bless start --engine node/)
  assert.equal(report(),original)

  write('lib/reader.server.ts',reader+'\nconst wrong:string=42')
  assert.match(build(false),/Type check failed[\s\S]*lib\/reader\.server\.ts.*TS2322/)
  assert.equal(report(),original)
  await verifyPage('first-typed-release')

  write('lib/reader.server.ts',reader)
  assert.match(build(true),/dist\/listening-room/)
  assert.notEqual(report(),original)
  assert.ok(readFileSync(executable).includes('repaired-typed-release'))
  await verifyPage('repaired-typed-release')

  write('dist/listening-room','unrelated local data')
  assert.match(build(false),/Refusing to replace an unrelated file/)
  assert.equal(readFileSync(executable,'utf8'),'unrelated local data')
  rmSync(executable)
  symlinkSync(join(cwd,'package.json'),executable)
  assert.match(build(false),/Refusing to replace an unrelated file/)
  assert.equal(readFileSync(executable,'utf8'),readFileSync(join(cwd,'package.json'),'utf8'))
})

test('a workspace app can inherit dependencies without a local package.json', {
  skip:existsSync(host) ? false : 'Missing target host.'
},t=>{
  const parent=join(repo,'.work')
  mkdirSync(parent,{recursive:true})
  const work=mkdtempSync(join(parent,'workspace-app-'))
  t.after(()=>rmSync(work,{recursive:true,force:true}))
  const cwd=join(work,'record shop')
  mkdirSync(join(cwd,'app'),{recursive:true})
  writeFileSync(join(cwd,'app/page.tsx'),'export default function Page(){return <h1>Records</h1>}')
  writeFileSync(join(cwd,'tsconfig.json'),readFileSync(join(repo,'examples/shop/tsconfig.json')))
  const run=(...flags)=>spawnSync(process.execPath,[cli,'build','--standalone',...flags],{cwd,encoding:'utf8',timeout:30000})
  const result=run()
  assert.equal(result.status,0,result.stderr)
  const dest=join(cwd,'dist/record-shop')
  assert(existsSync(dest))
  const before=hash(readFileSync(dest))
  for(const flags of [['--engine','node'],['--target','unknown'],['--port','8080']]) {
    const bad=run(...flags)
    assert.equal(bad.status,1)
    assert.match(bad.stderr,/--target/)
    assert.equal(hash(readFileSync(dest)),before)
  }
})
