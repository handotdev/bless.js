import assert from 'node:assert/strict'
import test from 'node:test'
import { DataCache } from '../packages/blessjs/src/cache.mjs'
import { SharedDataCache } from '../packages/blessjs/src/standalone/shared-cache.mjs'
import { prepareDocument, problemDocument } from '../packages/blessjs/src/document.mjs'
import { outgoing, webResponse, problem } from '../packages/blessjs/src/responses.mjs'
import { serialize } from '../packages/blessjs/src/serialize.mjs'

const url = 'https://example.test/library'
const request = (headers, method = 'GET') => new Request(url, { headers, method })

test('private requests never join an anonymous read or replace a warm public result', async () => {
  const cache = new DataCache()
  const ready = Promise.withResolvers()
  const publicRead = cache.read(url, 60, request(), () => ready.promise)
  const personal = (id, headers) => cache.read(url, 60, request(headers), (_, shared) => {
    assert.equal(shared, false)
    return { json: serialize({ id }) }
  })
  const first = await personal('Ada', { Cookie: 'visitor=Ada' })
  ready.resolve({ json: serialize({ id: 'public' }) })
  assert.equal((await publicRead).decision, 'miss')
  const second = await personal('Lin', { Authorization: 'Lin' })
  assert.equal(JSON.parse(first.json).id, 'Ada')
  assert.equal(JSON.parse(second.json).id, 'Lin')
  const hit = await cache.read(url, 60, request(), () => assert.fail('Expected the public entry'))
  assert.equal(JSON.parse(hit.json).id, 'public')
  assert.equal(hit.decision, 'hit')
})

test('local and shared caches bypass non-GET, private and revalidation requests before lookup', async t => {
  const original = globalThis.__blessCacheEvent
  t.after(() => {
    if (original === undefined) delete globalThis.__blessCacheEvent
    else globalThis.__blessCacheEvent = original
  })
  const native = { claim: () => assert.fail('Private data cannot enter the shared store') }
  for (const cache of [new DataCache(), new SharedDataCache(native)]) {
    for (const req of [request({}, 'HEAD'), request({ 'Cache-Control': 'private' }),
      request({ 'Cache-Control': 'max-age="0"' }), request({ 'Cache-Control': 'max-age=00' }),
      request({ Cookie: '' }), request({ Authorization: 'Lin' }), request({ 'Tenant-Id': 'library' })]) {
      const result = await cache.read(url, 60, req, (_, shared) => {
        assert.equal(shared, false)
        return { json: '1' }
      })
      assert.equal(result.decision, 'bypass')
    }
  }
})

function reply() {
  const headers = new Headers()
  return {
    headers,
    setHeader(name, value) {
      if (Array.isArray(value)) for (const item of value) headers.append(name, item)
      else headers.set(name, value)
    },
    hasHeader: name => headers.has(name), getHeader: name => headers.get(name),
    end(body) { this.body = body?.toString() }
  }
}

test('pages and personalized APIs cannot opt into shared caching through CDN overrides', async () => {
  const policy = { 'Cache-Control': 'public, max-age=60', 'CDN-Cache-Control': 'public',
    'Vercel-CDN-Cache-Control': 'public', 'Surrogate-Control': 'max-age=60' }
  const page = reply()
  outgoing(page, new Headers({ ...policy, 'X-Page': 'library' }))
  for (const name of Object.keys(policy)) assert.equal(page.headers.has(name), false)
  assert.equal(page.headers.get('X-Page'), 'library')
  async function api(headers, cookies = []) {
    const out = reply()
    const response = new Response(null, { headers: policy })
    for (const cookie of cookies) response.headers.append('Set-Cookie', cookie)
    await webResponse({ headers, method: 'GET' }, out, response, () => {})
    return out.headers
  }
  const shared = await api({})
  for (const [name, value] of Object.entries(policy)) assert.equal(shared.get(name), value)
  const cookies = ['a=example', 'b=sample']
  const personal = await api({}, cookies)
  assert.deepEqual(personal.getSetCookie(), cookies)
  for (const headers of [personal, await api({ cookie: '' }), await api({ authorization: 'Lin' })]) {
    assert.equal(headers.get('Cache-Control'), 'private, no-store')
    for (const name of Object.keys(policy).slice(1)) assert.equal(headers.has(name), false)
  }
})

test('serialized loader data uses the validated values and preserves ordinary JSON keys', () => {
  const data = JSON.parse('{"__proto__":"label","constructor":"name","rows":[{"value":2}]}')
  const source = new Proxy(data, { get() { assert.fail('No second read during JSON encoding') } })
  assert.deepEqual(JSON.parse(serialize(source)), data)
})

test('hydration data, assets and diagnostics are encoded in their own HTML contexts', () => {
  const manifest = { boot: '/assets/intro.js?one=1&two=2' }
  const route = { js: [manifest.boot, '/assets/"book".js'], browser: { css: ['/assets/books&art.css'] } }
  const render = prepareDocument(manifest, route)
  const state = { label: 'A & B <C> "notes"\u2028\u2029' }
  const html = render('<main>Library</main>', serialize(state))
  assert.ok(html.includes('src="/assets/intro.js?one=1&amp;two=2"'))
  assert.ok(html.includes('href="/assets/&quot;book&quot;.js"'))
  assert.ok(html.includes('href="/assets/books&amp;art.css"'))
  const embedded = html.match(/type="application\/json">([^<]*)<\/script>/)[1]
  assert.doesNotMatch(embedded, /[<>&\u2028\u2029]/)
  assert.deepEqual(JSON.parse(embedded), state)
  assert.throws(() => prepareDocument({ boot: 'https://example.test/boot.js' }, route)('', '{}'), /local browser asset/)
  const title = 'A & B <C>'
  assert.ok(problemDocument({ status: 500, title, detail: title }).includes('<h1>A &amp; B &lt;C&gt;</h1>'))
  const out = reply()
  problem({ method: 'GET', headers: {} }, out, 500, title, state.label)
  const script = out.body.match(/<script type="module">([^<]*)<\/script>/)[1]
  assert.deepEqual(JSON.parse(script.match(/^const id=(.*?),url=/)[1]), state.label)
})
