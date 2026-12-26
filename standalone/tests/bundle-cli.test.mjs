import { after, before, test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { launch } from './service.mjs'
import { cloneTestHost } from '../../tests/clone-test-host.mjs'
import { current, digest, json, make, targets } from '../vessel/shared.mjs'
import { releasePath, unpack } from '../production/release.mjs'

const repo = resolve(import.meta.dirname,'../..')
const platform = process.platform+'-'+process.arch
const source = join(repo,'packages/blessjs/bin')
const hash = bytes=>createHash('sha256').update(bytes).digest('hex')

// Use the distribution's own compiler, host and types as a pair. Test a
// separately built compact development host too when the checkout has one.
const skip = targets.includes(platform) ? false : 'No standalone release for '+platform
const workspace=join(repo,'.work')
const distribution={name:'vessel'}
before(()=>{
  if(skip)return
  const manifest=join(current,'manifest.json')
  assert.equal(digest(manifest),json(releasePath).manifest)
  const {generator,framework}=json(manifest)
  mkdirSync(workspace,{recursive:true})
  const dir=distribution.work=mkdtempSync(join(workspace,'checkout-cli-'))
  const tool=unpack(join(current,generator.name),generator,make(join(dir,'installer')))
  const sdk=unpack(join(tool,'runtime/vesseljs.tgz'),framework,make(join(dir,'sdk')))
  // Both archives and every member have been checked. The CLI only needs
  // the unpacked SDK while signing and replacing the test executable.
  rmSync(join(dir,'installer'),{recursive:true})
  for(const target of targets) cloneTestHost(join(sdk,'bin/standalone',target,'vessel'),target)
  symlinkSync(sdk,join(make(join(dir,'node_modules')),'vesseljs'))
  distribution.cli=join(sdk,'bin/vessel.mjs')
})
after(()=>{if(distribution.work)rmSync(distribution.work,{recursive:true,force:true})})

const variants=[distribution]
if(existsSync(join(source,'standalone',platform,'bless')))
  variants.push({name:'bless',work:workspace,cli:join(source,'bless.mjs')})

for(const variant of variants){
  const {name}=variant
  test(name+' CLI preserves a runnable release across incompatible packages, native addons and type errors, then replaces it on repair',{skip},async t=>{
    const {cli,work}=variant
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
      import type { PageProps } from "${name}js"
      import { read } from "../lib/reader.server"
      export async function load() { return { title: read() } }
      export default function Page({ data }: PageProps<typeof load>) { return <main>{data.title}</main> }`)
    write('lib/reader.server.ts',reader)
    write(dependency+'package.json','{"name":"@fixture/reader","version":"1.0.0","main":"index.cjs","types":"index.d.ts"}')
    write(dependency+'index.d.ts','export function read():string')
    write(dependency+'index.cjs','exports.read = () => "first-typed-release"')

    function build(success,...args) {
      const result = spawnSync(process.execPath,[cli,'build','--standalone',...args],{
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
      const info = JSON.parse(readFileSync(join(cwd,'.'+name+'/build/standalone.json'),'utf8'))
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
    // The recorded distribution predates the workspace's new recovery hint.
    const hint = name === 'vessel' ? 'vessel build and vessel start --engine node'
      : 'bless build and bless start. Both HTTP listeners run app code in Node.js.'
    assert(unsupported.includes(hint))
    assert.equal(report(),original)

    write(dependency+'index.cjs','exports.read = () => "repaired-typed-release"')
    write('lib/bindings.node','Deliberate extension-only fixture, never a loadable binary')
    write('lib/native.d.ts','declare module "*.node" { export const title: string }')
    write('lib/reader.server.ts','import { title } from "./bindings.node"; export const read = () => title')
    const native = build(false)
    assert.match(native,/app\/page.tsx → lib\/reader.server.ts.*Native addon ".*bindings\.node"/)
    assert(native.includes(hint))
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

    if(name==='vessel'){
      // A foreign binary cannot be executed here. Replace it with the local
      // target again and run it to validate both directions of the rebuild.
      build(true,'--target',platform==='linux-x64'?'linux-arm64':'linux-x64')
      build(true)
      await verifyPage('repaired-typed-release')
      const partial=readFileSync(executable).subarray(0,4096)
      write('dist/listening-room',partial)
      assert.match(build(false),/incomplete executable/)
      assert.deepEqual(readFileSync(executable),partial)
    }

    write('dist/listening-room','unrelated local data')
    assert.match(build(false),/Refusing to replace an unrelated file/)
    assert.equal(readFileSync(executable,'utf8'),'unrelated local data')
    rmSync(executable)
    symlinkSync(join(cwd,'package.json'),executable)
    assert.match(build(false),/Refusing to replace an unrelated file/)
    assert.equal(readFileSync(executable,'utf8'),readFileSync(join(cwd,'package.json'),'utf8'))
  })

  test(name+' workspace app can inherit dependencies without a local package.json',{skip},t=>{
    const {cli,work:parent}=variant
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
}
