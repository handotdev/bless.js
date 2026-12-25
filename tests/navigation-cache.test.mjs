import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import { DataCache } from '../packages/blessjs/src/cache.mjs'
import { compressionBudget, prepareBody, sendBody } from '../packages/blessjs/src/responses.mjs'

const url = 'https://example.test/shop'

test('overlapping responses use the UTF-8 byte threshold and keep each body separate', async () => {
  const req = { headers: { 'accept-encoding': 'gzip' } }
  const size = 32 * 1024
  let idle = 0
  const compress = compressionBudget(4, 2 * size, () => idle)
  const encode = text => prepareBody(req, text, { compress })
  const first = 'a'.repeat(size)
  const second = 'é'.repeat(size / 2)
  const third = 'b'.repeat(size)
  const raw = Buffer.from(first)
  const shortBurst = () => {
    for (let i = 0; i < 32; i++) assert.equal(compress(raw), undefined)
  }
  shortBurst()
  idle += 1
  shortBurst()
  assert.deepEqual(encode(first), prepareBody(req, first))
  assert.equal(encode(first.slice(1)).encoding, 'gzip')
  assert.deepEqual(encode(second), prepareBody(req, second))
  const pending = [encode(second), encode(third)]
  assert.ok(pending.every(job => job instanceof Promise))
  assert.deepEqual(encode(first), prepareBody(req, first))
  assert.deepEqual(await Promise.all(pending), [prepareBody(req, second), prepareBody(req, third)])
  await nextTurn()
  idle += 1
  shortBurst()
  assert.deepEqual(encode(second), prepareBody(req, second))
})

test('large gzip jobs overlap within input and job limits, then return to the direct path', async () => {
  const req = { headers: { 'accept-encoding': 'gzip' } }
  const text = 'Café '.repeat(32768)
  const size = Buffer.byteLength(text)
  for (const compress of [compressionBudget(2), compressionBudget(24, size)]) {
    const prepare = () => prepareBody(req, text, { compress })
    const first = prepare()
    assert.equal(first.encoding, 'gzip')
    const pending = prepare()
    assert.ok(pending instanceof Promise)
    const fallback = prepare()
    assert.deepEqual(fallback, first)
    const result = await pending
    assert.deepEqual(result, first)
    assert.equal(result.decodedBytes, size)
    assert.equal(gunzipSync(result.body).toString(), text)
    await nextTurn()
    assert.deepEqual(prepare(), first)
    const resumed = prepare()
    assert.ok(resumed instanceof Promise)
    assert.deepEqual(await resumed, first)
  }
})

test('small, non-gzip and already shared responses do not queue additional compression', async () => {
  const text = 'big'.repeat(65536)
  const req = { headers: { 'accept-encoding': 'gzip' } }
  const compress = compressionBudget()
  assert.equal(prepareBody(req, 'small', { compress }).encoding, 'identity')
  assert.equal(prepareBody(req, text, { compress }).encoding, 'gzip')
  assert.equal(prepareBody(req, 'a'.repeat(8192), { compress }).encoding, 'gzip')
  assert.equal(prepareBody({ headers: {} }, text, { compress }).encoding, 'identity')
  const cache = new DataCache()
  const { entry } = await cache.read(url, 60, new Request(url), () => ({ json: JSON.stringify(text) }))
  const once = prepareBody(req, entry.json, { cache, entry, compress })
  assert.equal(once.encoding, 'gzip')
  assert.equal(once.reused, undefined)
  const hit = prepareBody(req, entry.json, { cache, entry, compress })
  assert.equal(hit.reused, true)
  assert.equal(hit.body, cache.compressed.get(entry).body)
  assert.equal(hit.decodedBytes, once.decodedBytes)
  assert.deepEqual(Buffer.from(hit.body), once.body)
})

const read = (cache, label, headers, outgoing) => cache.read(url, 1, new Request(url, { headers }),
  () => ({ json: JSON.stringify(label.repeat(2048)), headers: outgoing }))

function send(cache, result, encoding = 'gzip') {
  const headers = new Headers()
  const snapshot = '{"build":"v1","data":' + result.json + '}'
  const req = { method: 'GET', headers: { 'accept-encoding': encoding } }
  const encoded = prepareBody(req, snapshot, { cache, entry: result.entry })
  const stats = sendBody(req, {
    setHeader: (name, value) => headers.set(name, value),
    getHeader: name => headers.get(name),
    hasHeader: name => headers.has(name),
    end(body) {
      assert.equal(Number(headers.get('content-length')), body.length)
      const decoded = headers.has('content-encoding') ? gunzipSync(body) : body
      assert.equal(decoded.toString(), snapshot)
    }
  }, 200, encoded, true)
  assert.equal(headers.get('vary'), 'Accept, Accept-Encoding')
  assert.equal(headers.get('content-type'), 'application/json; charset=utf-8')
  assert.equal(stats.bodyBytes, Number(headers.get('content-length')))
  assert.equal(stats.decodedBytes, Buffer.byteLength(snapshot))
  return stats
}

test('navigation gzip follows the exact public entry across hits, expiry and invalidation', async () => {
  let now = 0
  const cache = new DataCache({ now: () => now })
  const miss = await read(cache, 'é')
  const first = send(cache, miss)
  assert.equal(first.encoding, 'gzip')
  const compressed = cache.compressed.get(miss.entry)
  assert.equal(compressed.body.buffer.byteLength, first.bodyBytes, 'no retained zlib slab')
  assert.equal(cache.bytes, first.bodyBytes + Buffer.byteLength(miss.json))
  const hit = await read(cache, 'different')
  assert.equal(hit.entry, miss.entry)
  assert.equal(send(cache, hit, 'br, gzip;q=0').encoding, 'identity')
  assert.deepEqual(send(cache, hit, 'gzip, br'), first)
  assert.equal(cache.compressed.get(hit.entry), compressed)
  now = 1000
  const next = await read(cache, '雪')
  assert.equal(cache.compressed.size, 0)
  send(cache, miss)
  assert.equal(cache.compressed.size, 0, 'a late response cannot attach to a new entry')
  send(cache, next)
  cache.clear()
  send(cache, next)
  assert.equal(cache.compressed.size, 0)
  assert.equal(cache.bytes, 0)
})

test('private and header-bearing loads cannot read or replace public navigation bytes', async () => {
  const cache = new DataCache()
  const miss = await read(cache, 'guest')
  send(cache, miss)
  const bytes = cache.bytes
  for (const headers of [{ cookie: '' }, { authorization: 'test' }, { 'x-user': 'A' }, { 'cache-control': 'no-cache' }]) {
    const personal = await read(cache, 'personal', headers)
    assert.equal(personal.entry, undefined)
    assert.equal(personal.decision, 'bypass')
    send(cache, personal)
  }
  assert.equal(cache.bytes, bytes)
  send(cache, await read(cache, 'different'))
  cache.clear()
  const fresh = await read(cache, 'unique', {}, new Headers({ 'set-cookie': 'visitor=Ada' }))
  assert.equal(fresh.entry, undefined)
  send(cache, fresh)
  assert.equal(cache.bytes, 0)
})

test('optional compressed copies yield to loader data and leave with evicted entries', async () => {
  const cache = new DataCache({ maxBytes: 4100, maxEntries: 2 })
  const first = await read(cache, 'a')
  send(cache, first)
  assert.equal(cache.compressed.size, 1)
  const insert = (key, json) => cache.read(key, 5, new Request(url), () => ({ json }))
  await insert('second', first.json)
  assert.equal(cache.bytes, 4100)
  assert.equal(cache.compressed.size, 0)
  assert.equal(cache.entries.get(url), first.entry)
  send(cache, first)
  assert.equal(cache.bytes, 4100)
  cache.evict('second')
  send(cache, first)
  await insert('second', '1')
  await insert('third', '2')
  assert.equal(cache.entries.has(url), false)
  assert.equal(cache.bytes, 2)
  assert.equal(cache.compressed.size, 0)
})
