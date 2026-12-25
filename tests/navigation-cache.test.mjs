import assert from 'node:assert/strict'
import test from 'node:test'
import { gunzipSync } from 'node:zlib'
import { DataCache } from '../packages/blessjs/src/cache.mjs'
import { json } from '../packages/blessjs/src/responses.mjs'

const url = 'https://example.test/shop'
const read = (cache, label, headers, outgoing) => cache.read(url, 1, new Request(url, { headers }),
  () => ({ json: JSON.stringify(label.repeat(2048)), headers: outgoing }))

function send(cache, result, encoding = 'gzip') {
  const headers = new Headers()
  const snapshot = '{"build":"v1","data":' + result.json + '}'
  const stats = json({ method: 'GET', headers: { 'accept-encoding': encoding } }, {
    setHeader: (name, value) => headers.set(name, value),
    getHeader: name => headers.get(name),
    hasHeader: name => headers.has(name),
    end(body) {
      assert.equal(Number(headers.get('content-length')), body.length)
      const decoded = headers.has('content-encoding') ? gunzipSync(body) : body
      assert.equal(decoded.toString(), snapshot)
    }
  }, 200, snapshot, cache, result.entry)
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
