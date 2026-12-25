import test from 'node:test'
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { compiler } from '../packages/blessjs/src/build.mjs'
import { checkBrowserGlobals } from '../packages/blessjs/src/split.mjs'
import { root } from './support.mjs'

const marker = 'VESSEL_PRIVATE_FIXTURE'
function project(t, dev) {
  const work = join(root, '.work')
  mkdirSync(work, { recursive: true })
  const dir = mkdtempSync(join(work, 'server-boundary-'))
  const out = join(dir, '.bless/test')
  const c = compiler(dir, out, dev)
  t.after(async () => {
    await c.dispose()
    rmSync(dir, { recursive: true, force: true })
  })
  const put = (file, source) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), source)
  }
  return { dir, out, put, compile: () => c.run() }
}

test('browser settings allow scoped names, types and NODE_ENV without reading private values', () => {
  const check = source => checkBrowserGlobals(source, 'app/entry.ts')
  check('function name(process) { return process.env.NAME }')
  check('const mode = process.env.NODE_ENV')
  check('type Env = typeof process.env')
  check('const env = <number>value')
  check('const sample = "process.env.SAMPLE"')
  assert.throws(() => check('declare const process: NodeJS.Process; const value = process.env.NAME'), /Server environment/)
  for (const read of ['process.env.NAME', 'process["env"]', 'process?.env', 'globalThis.process.env',
    'import.meta.env', 'process']) {
    assert.throws(() => check('const value = ' + read), /app\/entry\.ts:1:\d+.*Server environment.*load\(\)/)
  }
})

for (const dev of [false, true]) {
  const mode = dev ? 'development' : 'production'
  test(mode + ' removes type-only remnants of mixed server imports under verbatimModuleSyntax', async t => {
    const { out, put, compile } = project(t, dev)
    put('tsconfig.json', '{"compilerOptions":{"verbatimModuleSyntax":true}}')
    put('lib/store.server.ts', `
      export type Row = { name:string }
      export const read = () => ({name:'${marker}'})
    `)
    const page = `
      import { read, type Row as Item } from '../lib/store.server'
      export function load() { return read() }
      export default function Page({data}:{data:Item}) { return <button onClick={()=>{}}>{data.name}</button> }
    `
    put('app/page.tsx',page)
    const build = await compile()
    const assets = dev ? [...build.memory.browser.values()] : build.assets.map(a=>readFileSync(join(out,a.file)))
    assert.ok(assets.length)
    for (const bytes of assets) assert.ok(!bytes.includes(marker))
    put('app/page.tsx',page.replace('{data.name}','{read().name}'))
    await assert.rejects(compile(),/Server-only dependency/)
  })

  test(mode + ' resolves package styles and CSS modules with the same exports on both sides', async t => {
    const { out, put, compile } = project(t, dev)
    const pkg = 'node_modules/@demo/theme/'
    put(pkg+'package.json', JSON.stringify({name:'@demo/theme',exports:{
      './base.css':{browser:'./base.css',default:'./unsupported.css'},
      './badge.module.css':{browser:'./badge.module.css',default:'./unsupported.css'}
    }}))
    put(pkg+'base.css','h1 { color: tomato }')
    put(pkg+'badge.module.css','.badge { display: grid }')
    put('app/layout.tsx', `
      import '@demo/theme/base.css'
      export default function Layout({children}) { return <main>{children}</main> }
    `)
    put('app/page.tsx','export default function Page(){return <h1>Home</h1>}')
    put('app/badge/page.tsx',`
      import names from '@demo/theme/badge.module.css'
      export default function Badge(){return <span className={names.badge}>OK</span>}
    `)
    const build = await compile()
    const home = build.routes.find(r=>r.pattern==='/')
    const badge = build.routes.find(r=>r.pattern==='/badge')
    if (!dev) assert.equal(home.delivery.mode,'html')
    assert.ok(home.browser.css.length)
    build.memory?.prepare(badge.server)
    const modules = await Promise.all(badge.server.map(file=>import(join(out,file))))
    const name = modules.at(-1).default().props.className
    assert.ok(name)
    const css = badge.browser.css.map(path=>{
      const {file} = build.assets.find(a=>a.path === path)
      return Buffer.from(build.memory?.browser.get(file) ?? readFileSync(join(out,file))).toString()
    }).join('')
    assert.ok(css.includes('.'+name), css)
    assert.match(css,/display:\s*grid/)
    assert.match(css,/h1\s*\{/)
  })

  test(mode + ' refuses JavaScript disguised as an npm stylesheet', async t => {
    const { put, compile } = project(t, dev)
    put('node_modules/theme/package.json', JSON.stringify({name:'theme',exports:{'./base.css':'./run.js'}}))
    put('node_modules/theme/run.js','console.log("not a stylesheet")')
    put('app/page.tsx',`
      import 'theme/base.css'
      export default function Page(){return <h1>Hello</h1>}
    `)
    await assert.rejects(compile(),/Expected theme\/base\.css to resolve to a stylesheet/)
  })

  test(mode + ' keeps loader settings private and checks the whole browser import graph', async t => {
    const { out, put, compile } = project(t, dev)
    put('lib/.server/data.ts', 'export const label = "' + marker + '"')
    put('lib/view.ts', 'export const view = process.env.NODE_ENV')
    put('app/page.tsx', `
      import { label } from '../lib/.server/data'
      import { view } from '../lib/view'
      export function load() { return Boolean(process.env.${marker} ?? label) }
      export default function Page() { return <p>{view}</p> }
    `)
    const built = await compile()
    assert.equal(built.routes[0].loader, true)
    const assets = dev ? [...built.memory.browser.values()] :
      built.assets.map(asset => readFileSync(join(out, asset.file)))
    assert.ok(assets.length)
    for (const bytes of assets) assert.ok(!bytes.includes(marker))
    for (const [source, expected] of [
      ['export { label as view } from "./.server/data"', /Server-only dependency/],
      ['export const view = () => import("./.server/data")', /Server-only dependency/],
      ['export const view = process.env.' + marker, /Server environment access/]
    ]) {
      put('lib/view.ts', source)
      await assert.rejects(compile(), error => {
        assert.match(error.message, expected)
        assert.match(error.message, /lib\/view\.ts/)
        assert.ok(!error.message.includes(marker))
        return true
      })
    }
  })

  test(mode + ' permits server illustrations in public and CSS without exposing marked files', async t => {
    const { dir, put, compile } = project(t, dev)
    put('app/page.tsx', 'import "./server.css"; export default function Page() { return null }')
    put('app/server.css', 'body { background-image: url("/server.svg?v=1"), url("./server.svg") }')
    put('app/server.svg', '<svg/>')
    put('public/server.svg', '<svg/>')
    put('public/icons/SERVER.PNG', 'image')
    const { assets } = await compile()
    assert.ok(assets.some(asset => asset.path === '/server.svg' && asset.type === 'image/svg+xml'))
    assert.ok(assets.some(asset => asset.path === '/icons/SERVER.PNG' && asset.type === 'image/png'))
    assert.ok(assets.some(asset => asset.kind === 'asset' && asset.type === 'image/svg+xml'))

    put('lib/icon.server.svg', marker)
    put('app/server.css', 'body { background-image: url("../lib/icon.server.svg") }')
    await assert.rejects(compile(), /Server-only dependency/)
    symlinkSync('icon.server.svg', join(dir, 'lib/alias.svg'))
    put('app/server.css', 'body { background-image: url("../lib/alias.svg") }')
    await assert.rejects(compile(), /belongs on the server|Server-only dependency/)
  })

  test(mode + ' refuses private files before making public assets available', async t => {
    const { dir, out, put, compile } = project(t, dev)
    put('app/page.tsx', 'export default function Page() { return null }')
    for (const file of ['public/keys/signing.key', 'public/service.env.local', 'public/config.server.json',
      'public/settings.server/options.json', 'public/cert.pfx', 'public/server.json', 'public/server.js',
      'public/diagram.server.svg', 'public/settings.server/server.svg', 'public/server.env.svg']) {
      put(file, marker)
      await assert.rejects(compile(), /server-only.*outside public/)
      assert.ok(!existsSync(join(out, file)))
      rmSync(join(dir, file))
    }
    put('public/server/status.json', '{}')
    assert.ok((await compile()).assets.some(asset => asset.path === '/server/status.json'))
  })
}
