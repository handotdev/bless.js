import assert from 'node:assert/strict'
import test from 'node:test'
import { deferredLoader, framePage } from '../packages/blessjs/src/stream-page.mjs'
import { documentStart, prepareDocument } from '../packages/blessjs/src/document.mjs'
import { splitPage } from '../packages/blessjs/src/split.mjs'

test('stream is a literal page export and is removed before compiling browser code', () => {
  const statement = 'export const stream = true'
  assert.equal(splitPage(statement).code,'')
  assert.deepEqual(splitPage(statement).exports,['stream'])
  for (const code of ['export const stream = enable()', 'export let stream = true',
    'export function stream() {}', 'export { value as stream } from "./config"'])
    assert.throws(() => splitPage(code),/export const stream = true/)
})

test('streamed metadata survives every UTF-8 split and preserves the normal document structure', async () => {
  const manifest = {boot:'/_bless/b.js'}
  const route = {browser:{css:['/_bless/a.css']},js:[manifest.boot,'/_bless/page.js']}
  const render = prepareDocument(manifest,route)
  const start = documentStart(manifest,route)
  const state = JSON.stringify({value:'</script><b>private</b>🇫🇷'})
  for (const body of ['', '<title>空</title>', '<title>🌊 東京</title><meta name="city" content="Oslo"/><link href="/x" rel="icon"/><main>Å 🇵🇪</main>']) {
    const bytes = Buffer.from(body)
    for (let i=0; i<=bytes.length; i++) {
      const framed = ReadableStream.from([bytes.subarray(0,i),bytes.subarray(i)])
        .pipeThrough(framePage(start,state,undefined,()=>{}))
      assert.equal(await new Response(framed).text(),render(body,state),'byte '+i)
    }
  }
})

test('pending data gets a separate snapshot from the values that React may mutate', async () => {
  const {signal} = new AbortController()
  const raw = { title:'shelf', rows:[{id:1}], late:Promise.resolve({title:'original'}),
    ['__proto__']:Promise.resolve('ordinary key'), then:Promise.resolve(null) }
  const {data, keys, ready} = deferredLoader(raw,signal)
  assert.deepEqual(JSON.parse(keys),['late','__proto__','then'])
  data.rows[0].id = 2
  ;(await data.late).title = 'mutated'
  assert.equal(raw.rows[0].id,1)
  assert.equal((await raw.late).title,'original')
  const snapshot = JSON.parse(await ready)
  assert.equal(snapshot.rows[0].id,1)
  assert.equal(snapshot.late.title,'original')
  assert.equal(snapshot.__proto__,'ordinary key')
  assert.equal(snapshot.then,null)
  assert.equal(Object.getPrototypeOf(data),Object.prototype)
})

test('deferred values respect validation and cache limits, and stop waiting on disconnect', async () => {
  const controller = new AbortController()
  const {signal} = controller
  assert.throws(() => deferredLoader({book:Promise.resolve(3)},signal,30),/shared cache/)
  let touched = false
  const field = { get secret() { touched = true; return 'secret' } }
  assert.throws(() => deferredLoader({book:Promise.resolve('x'), field},signal),/computed property/)
  for (const value of [field, {nested:Promise.resolve(1)}, new Date(), undefined, NaN]) {
    const result = deferredLoader({book:Promise.resolve(value)},signal)
    await assert.rejects(result.ready,/Return JSON data only/)
  }
  assert.equal(touched,false)
  const hanging = deferredLoader({ wait:new Promise(()=>{}) },signal)
  controller.abort()
  await assert.rejects(hanging.ready,{name:'AbortError'})
})
