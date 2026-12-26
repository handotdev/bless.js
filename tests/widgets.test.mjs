import assert from 'node:assert/strict'
import test from 'node:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { exportSite } from '../packages/blessjs/src/export.mjs'
import { compiler } from '../packages/blessjs/src/build.mjs'
import { parsePage, splitPage } from '../packages/blessjs/src/split.mjs'
import { widgetPlan, widgetVerifier } from '../packages/blessjs/src/widget-plan.mjs'
import { root, text, json } from './support.mjs'

const counter = `import { useState } from 'react'
  function Like({count=0}) {
    const [n,change] = useState(count)
    return <button onClick={()=>change(n+1)}>Like {n}</button>
  }`
const page = (jsx, prefix=counter, extra='') => `${prefix}
  export function load() { return { count:4, secret:'SERVER_ONLY_HELPER' } }
  export default function Page({data}) { ${extra}
    return <main><h1>SERVER_HEADING</h1>${jsx}</main>
  }`
const host = '<aside><Like count={data.count}/></aside>'

function plan(code) {
  const {code:client} = splitPage(code)
  return widgetPlan(parsePage(client,'page.tsx'),client,{loader:true})
}

test('extract only independent, unconditional React children with a natural host', () => {
  const widgets = plan(page(host + '<div>\n  {/* slot */}\n  <Like count={5}/>\n</div>'))
  assert.deepEqual(widgets.order,['Like','Like'])
  assert.doesNotMatch(widgets.body,/SERVER_|export default|function load|function Page/)
  assert.match(widgets.body,/useState/)
  assert.deepEqual(plan(page(host,'import { Counter as Like } from "./buttons"')).order,['Like'])
  assert.deepEqual(plan(page(host,'const Like = ({count}) => <b>{count}</b>')).order,['Like'])
  for (const jsx of [
    '<Like/>', '<div> <Like/></div>', '<div><Like/>suffix</div>', '<aside><Like/><Like/></aside>',
    '<div><Like>child</Like></div>', '<span><Like/></span>', '<div><Like {...data}/></div>',
    '<div><Like callback={save}/></div>', '<div><Like ref={data.name}/></div>',
    '<div><Like key={data.id}/></div>', '<div><Like count={data.items.map}/></div>',
    '<form><div><Like/></div></form>', '<div onClick={save}><Like/></div>',
    '<div><Like count={getCount()}/></div>', '<div data-vessel-root="1"><Like/></div>',
    '{data.count && <div><Like/></div>}', '{data.map(x=><div><Like/></div>)}',
    '<div><Unknown/></div>', '<aside><Like count={data.count/0}/></aside>'
  ]) assert(!plan(page(jsx)),jsx)
  for (const before of ['"use client";','/* @jsxImportSource alternative */','import "./track";',
    'const created=run();','import { Link } from "blessjs";','const Config = makeProvider();']) {
    assert(!plan(before + '\n' + page(host)),before)
  }
  for (const body of ['useEffect(() => {},[])','const Like=data.count','const theme=readTheme()'])
    assert(!plan(page(host,counter,body)),body)
  assert(!plan(page(host,counter.replace('Like {n}', '<Page/>'))))
  assert(!plan(page(host).replace('Page({data})','Page({data:{map:data}})').replace('data.count','data')))
  assert.deepEqual(plan(page(host.replace('Like','LikePage'),'import {Like as LikePage} from "./buttons"')).order,['LikePage'])
})

test('validate the compiled graph before enabling islands and keep full pages for uncertain layouts or imports',async t => {
  mkdirSync(join(root,'.work'),{recursive:true})
  const dir=mkdtempSync(join(root,'.work/islands-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const put=(path,code)=>{
    mkdirSync(dirname(join(dir,path)),{recursive:true})
    writeFileSync(join(dir,path),code)
  }
  const source=page(host)
  const imported=page(host,'import Like from "./Like"')
  put('app/page.tsx',source)
  const ready = 'import { useHydrated } from "blessjs";\n'+source.replace('<button onClick','<button disabled={!useHydrated()} onClick')
  put('app/ready/page.tsx',ready)
  put('app/alias/page.tsx',ready)
  put('app/alias/tsconfig.json',JSON.stringify({compilerOptions:{paths:{blessjs:['./substitute.ts']}}}))
  put('app/alias/substitute.ts','globalThis.ran=true; export const useHydrated=()=>false')
  put('app/article/page.tsx',imported)
  put('app/article/Like.tsx',counter.replace('function Like','export default function Like'))
  put('app/private/page.tsx',imported)
  put('app/private/Like.tsx','globalThis.ran=true;\n' + counter.replace('function Like','export default function Like'))
  put('app/layout-test/page.tsx',source)
  put('app/layout-test/layout.tsx','import {useState} from "react"; export default function Layout({children}) {useState(1);return <main>{children}</main>}')
  put('app/side-effect/page.tsx','import "./setup";\n'+source)
  put('app/side-effect/setup.ts','globalThis.ran=true')
  put('app/intended/page.tsx','"use client";\n'+source)
  put('app/plain/page.tsx','export default ()=><p>HTML</p>')
  const target = join(dir,'.bless/build')
  const build=compiler(dir,target)
  t.after(()=>build.dispose())
  const manifest=await build.run()
  assert(manifest.boot && manifest.index)
  for (const route of manifest.routes) {
    assert(route.browser.modules.length,route.file)
    const code=route.js.map(path=>text(join(target,manifest.assets.find(a=>a.path===path).file))).join('')
    assert.doesNotMatch(code,/SERVER_ONLY_HELPER/)
    if (route.pattern==='/' || route.pattern==='/article' || route.pattern==='/ready') {
      assert.deepEqual(route.widgets,['Like'])
      assert.equal(route.browser.islands,1)
      assert(!route.js.includes(manifest.boot))
      assert.doesNotMatch(code,/SERVER_HEADING/)
    } else if (route.pattern==='/plain') assert.deepEqual(route.js,[])
    else {
      assert(!route.browser.islands,route.file)
      assert(route.js.includes(manifest.boot))
      assert.match(code,/SERVER_HEADING/)
    }
  }
  const publicPaths=new Set(manifest.assets.map(asset=>asset.path))
  for (const route of manifest.routes)
    for (const path of [...route.js,...route.browser.modules]) assert(publicPaths.has(path))
  assert.equal(manifest.assets.filter(a=>a.path.includes('islands-')).length,3)
  // Rebuild against a different file behind the same import specifier.
  put('app/article/Like.tsx','"use client";\n'+counter.replace('function Like','export default function Like'))
  const updated = await build.run()
  assert(!updated.routes.find(r=>r.pattern==='/article').browser.islands)
})

test('export writes the real host, its own bootstrap, CSS and a props-only state',async t => {
  mkdirSync(join(root,'.work'),{recursive:true})
  const dir=mkdtempSync(join(root,'.work/export-widgets-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  mkdirSync(join(dir,'app'))
  writeFileSync(join(dir,'tsconfig.json'),text('tests/fixture/tsconfig.json'))
  writeFileSync(join(dir,'app/style.css'),'main > aside { padding:8px }')
  writeFileSync(join(dir,'app/page.tsx'),`import './style.css'
    import { useState } from 'react'
    import type { PageProps } from 'blessjs'
    export const prerender = true
    export function load(){return {count:4,unused:'OMIT_THIS_DATA'}}
    function Likes({count}:{count:number}) {
      const [n,set]=useState(count)
      return <button onClick={()=>set(n+1)}>{n}</button>
    }
    export default function Page({data}:PageProps<typeof load>) {
      return <main><h1>SHELL_ONLY</h1><aside><Likes count={data.count}/></aside></main>
    }`)
  await exportSite(dir)
  const manifest=json(join(dir,'.bless/build/manifest.json'))
  assert.equal(manifest.index,null)
  assert.equal(manifest.boot,null)
  const route=manifest.routes[0]
  const body=text(join(dir,'dist/index.html'))
  assert.match(body,/<h1>SHELL_ONLY<\/h1><aside data-vessel-root="0"><button>4<\/button><\/aside>/)
  assert.doesNotMatch(body,/OMIT_THIS_DATA|routes-|"modules"/)
  assert(body.includes('src="'+route.js[0]+'"'))
  assert.equal(route.browser.css.length,1)
  assert(body.includes('href="'+route.browser.css[0]+'"'))
  for (const asset of manifest.assets) {
    const bytes=text(join(dir,'dist',asset.path))
    assert.doesNotMatch(bytes,/OMIT_THIS_DATA|SHELL_ONLY/)
  }
})

test('pages sharing a component file hydrate it alone only when that file is safe', async t => {
  mkdirSync(join(root,'.work'),{recursive:true})
  const dir = mkdtempSync(join(root,'.work/shared-widgets-'))
  t.after(() => rmSync(dir,{recursive:true,force:true}))
  const put = (path,code) => {
    mkdirSync(dirname(join(dir,path)),{recursive:true})
    writeFileSync(join(dir,path),code)
  }
  const safe = counter.replace('function Like','export function Like') + '\nexport default function Other() { return <b>Other</b> }'
  put('components/safe.tsx',safe)
  put('components/unsafe.tsx','globalThis.ran = true;\n' + safe)
  put('app/page.tsx','export default () => <p>Home</p>')
  put('app/safe-named/page.tsx',page(host,'import { Like } from "../../components/safe"'))
  put('app/safe-default/page.tsx',page(host,'import Like from "../../components/safe"'))
  put('app/unsafe-first/page.tsx',page(host,'import { Like } from "../../components/unsafe"'))
  put('app/unsafe-second/page.tsx',page(host,'import { Like } from "../../components/unsafe"'))
  const build = compiler(dir,join(dir,'.bless/build'))
  t.after(() => build.dispose())
  const { routes } = await build.run()
  assert.deepEqual(Object.fromEntries(routes.map(r => [r.pattern,r.delivery.mode])), {
    '/':'html', '/safe-named':'islands', '/safe-default':'islands', '/unsafe-first':'full', '/unsafe-second':'full'
  })
})

test('read a shared component once per build and still check the names each page imports', () => {
  const jsx = { path:'node_modules/react/jsx-runtime.js', kind:'import-statement', original:'react/jsx-runtime' }
  const shared = { path:'components/buy.tsx', kind:'import-statement', original:'./buy' }
  const inputs = { 'components/buy.tsx':{ imports:[jsx] }, 'app/page.tsx':{ imports:[jsx,shared] } }
  let reads = 0
  const verify = widgetVerifier(inputs,{ get() { reads++; return 'export function Buy() { return <button>Buy</button> }' } })
  const imports = name => ({ imports:new Map([['./buy',[name]]]) })
  assert.equal(verify('app/page.tsx',imports('Buy')),true)
  assert.equal(verify('app/page.tsx',imports('Missing')),false)
  assert.equal(verify('app/page.tsx',imports('Buy')),true)
  assert.equal(reads,1)
})
