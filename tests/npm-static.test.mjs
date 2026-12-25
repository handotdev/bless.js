import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePage, splitPage } from '../packages/blessjs/src/split.mjs'
import { readFileSync } from 'node:fs'
import { prepareDocument } from '../packages/blessjs/src/document.mjs'
import { specializeDocument, staticView, standardInputs } from '../packages/blessjs/src/static-view.mjs'

const view = (code, layout) => staticView(parsePage(code, 'app/page.tsx'), layout)
const simple = 'export default function Page() { return <h1>Hello</h1> }'

test('HTML-only proof covers literal JSX, CSS and transparent layout slots', () => {
  for (const code of [
    simple,
    'import "./style.css"; export default () => <><title>Test</title><main className="card" tabIndex={0}>{42} {/* literal */}</main></>',
    'import type { ReactNode } from "react"; export default function(): ReactNode { return <p>OK</p> }',
  ]) assert(view(code), code)
  const layout = 'export default function Layout({children}: {children: React.ReactNode}) {return <article>{children}</article>}'
  assert(view(layout, true))
  assert(!view(layout))
  assert(!view(layout.replace('{children}</article>', '{children}{children}</article>'), true))
  assert(!view(layout.replace('{children}:', '{children = action()}:'), true))
  assert(!view(layout.replace('<article>', '<article onClick={click}>'), true))
})

test('any unproven syntax preserves hydration and server splitting', () => {
  for (const prefix of [
    '"use client";', '/* @jsxImportSource custom */', 'import "./analytics";',
    'import { init } from "./x";', 'sideEffect();', 'const t = 1;',
    'export const load = () => ({})', 'export const cache = {seconds: 2};',
    'export * from "./api";', 'export const hydrate = true;', 'enum E { x = init() }'
  ]) assert(!view(prefix + '\n' + simple), prefix)
  for (const jsx of [
    '<Button/>', '<Lib.Page/>', '<x-custom/>', '<script/>', '<svg/>', '<input/>', '<div ref={ref}/>',
    '<p {...props}/>', '<p onClick={() => {}}/>', '<p onMouseDown/>', '<p suppressHydrationWarning/>',
    '<p>{Date.now()}</p>', '<p dangerouslySetInnerHTML={{__html:html}}/>', '<section>{items}</section>',
    '<main style={styles}/>', '<link rel="modulepreload" href="/app.js"/>', '<a data-bless-link href="/"/>'
  ]) assert(!view('export default () => ' + jsx), jsx)
  for (const fn of [
    '() => { useEffect(fn); return <p/> }', 'async () => <div/>', '(x = effect()) => <div/>',
    'function App(){ "use client"; return <main/> }', 'Page'
  ]) assert(!view('export default ' + fn), fn)
  for (const code of [
    'export function load(){return null}', 'export const lo\\u0061d = () => null',
    'export { load } from "./private.server"', 'function read(){}; export { read as load }'
  ]) {
    const split = splitPage(code + '\n' + simple)
    assert.deepEqual(split.exports, ['load'])
    assert.equal(split.code.trim().replace(/^;\s*/, ''), simple)
  }
  assert.throws(() => splitPage('export * from "./private.server"'), /cannot use export/)
  assert.throws(() => splitPage('export const cache = {seconds:2}'), /needs an exported load/)
})

test('loader JSON, validation and standard forms are safe only with a closed view', () => {
  const opts = { loader:true, action:true }
  function proof(jsx, params = 'data, actionData', before = '') {
    return staticView(parsePage(`export default function Page({${params}}) {${before}; return ${jsx}}`),false,opts)
  }
  for (const jsx of [
    '<main>{data.user.name} {actionData?.error}</main>',
    '<main>{data.user.name?.trim().toUpperCase()} {actionData?.error?.trimEnd()}</main>',
    '<main>{data.prices.map(price => <p>{price.toFixed(2)}</p>)}</main>',
    '<p title={data.name.trimStart()}>{data.name.toLowerCase()}</p>',
    '<main><a aria-current={data.active ? "page" : undefined}>Docs</a></main>',
    '<main>{data.tracks.map(({name}, i) => <p key={i}>{name}</p>)}</main>',
    '<form method="post"><input name="title"/><button>{data.saved ? "Remove" : "Save"}</button></form>',
    '<form method="post">{actionData && <p role="alert">{actionData.error}</p>}</form>',
    '<ul>{data.map(item => item.show ? <li>{item.title}</li> : null)}</ul>'
  ]) assert(proof(jsx),jsx)
  assert(proof('<div>{name}</div>', 'data', 'const {name} = data.user'))
  for (const jsx of [
    '<div>{window.name}</div>', '<div>{data.click()}</div>', '<div>{data[window.name]}</div>',
    '<p>{window.name.trim()}</p>', '<p>{read().trim()}</p>', '<p>{data.name.trim(effect())}</p>',
    '<p>{data.name["trim"]()}</p>', '<p>{data.name.toLocaleUpperCase()}</p>',
    '<p>{data.price.toFixed(read())}</p>', '<p>{data.price.toFixed(101)}</p>',
    '<p>{data.name.trim.call(data)}</p>', '<p>{data.list.sort()}</p>',
    '<form onSubmit={data.submit}/>', '<form><input onInput={fn}/></form>',
    '<main>{data.map(item=><button onClick={item.click}/>)}</main>',
    '<p>{data.map(useItem)}</p>', '<p>{data.map(({title = effect()}) => title)}</p>',
    '<div>{data.name && <Custom/>}</div>', '<form><button {...attrs}/></form>',
    '<main>{data.constructor.name}</main>', '<div>{data.length++}</div>'
  ]) assert(!proof(jsx),jsx)
  assert(!proof('<p>{data}</p>','data = useLoader()'))
  assert(!proof('<p>{data}</p>','data','const x = read()'))
  assert(!proof('<button>{pending}</button>','pending'))
  assert(!proof('<main aria-label={unknown}/>'))
  assert(!view('export default function undefined(){ return <main>{undefined}</main> }'))
  assert(!view('import { x as undefined } from "./x"; export default () => <p>{undefined}</p>'))
})

test('a fully hydrated standalone app keeps the original document renderer', () => {
  const source = readFileSync(new URL('../packages/blessjs/src/document.mjs', import.meta.url), 'utf8')
  const page = {kind:'page',js:['/app.js']}
  const full = specializeDocument(source, [page,{kind:'api'}])
  assert(!full.includes('!route.js.length'))
  assert(full.includes('escapeJSON(state)'))
  assert.equal((full.match(/<!doctype html>/g) ?? []).length, 2)
  assert.doesNotThrow(() => parsePage(full,'document.mjs'))
  for (const js of [null, undefined, {}])
    assert.equal(specializeDocument(source, [page,{kind:'page',js}]),source)
  const changed = source.replace('!route.js.length','otherCondition()')
  assert.equal(specializeDocument(changed,[page]),changed)
})

test('select the standalone template once per route and preserve the reference document', async () => {
  const source = readFileSync(new URL('../packages/blessjs/src/document.mjs', import.meta.url), 'utf8')
  const serializer = new URL('../packages/blessjs/src/serialize.mjs',import.meta.url)
  const css = ['/_bless/styles.css']
  const plain = {kind:'page',js:[],browser:{css}}
  const client = {kind:'page',js:['/_bless/boot.js','/_bless/page.js'],browser:{css}}
  const manifest = {boot:client.js[0]}
  for (const routes of [[plain],[client],[client,plain]]) {
    const code = specializeDocument(source,routes)
    if (routes.length===1 && routes[0]===plain) assert(!code.includes('escapeJSON(state)'))
    const module = code.replace("'./serialize.mjs'",JSON.stringify(serializer.href))
    const optimized = await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'))
    for (const page of routes) {
      let reads = 0
      const route = {...page,get js(){reads++;return page.js}}
      const renderer = optimized.prepareDocument(manifest,route)
      const before = reads
      const original = prepareDocument(manifest,page)
      for (const markup of [
        '', '<main>Fresh data</main>', '<title>First</title><meta name="author" content="A"/><link rel="icon" href="/a"><div>One</div>',
        '<title>Second</title><p>Two</p>', '<main>After metadata</main>'
      ]) {
        const snapshot = JSON.stringify({markup, value:'</script><div>&\u2028'})
        assert.equal(renderer(markup,snapshot),original(markup,snapshot))
      }
      assert.equal(reads,before,'Rendering a new request must not recheck the JS list')
    }
  }
})

test('custom JSX and remapped code imports keep the browser entry', () => {
  const react = { original:'react/jsx-runtime', path:'node_modules/react/jsx-runtime.js', kind:'import-statement' }
  const css = { original:'./s.css', path:'app/s.css', kind:'import-statement' }
  assert(standardInputs({ imports: [react,css] }))
  assert(!standardInputs({ imports: [css] }))
  assert(!standardInputs({ imports: [react, {...css, path:'app/s.css.ts'}] }))
  assert(!standardInputs({ imports: [{...react, original:'custom/jsx-runtime'}] }))
  assert(!standardInputs({ imports: [{...react, path:'app/jsx-runtime.js'}] }))
  assert(!standardInputs({ imports: [{...react, external:true}] }))
})
