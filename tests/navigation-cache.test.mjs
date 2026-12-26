import assert from 'node:assert/strict'
import test from 'node:test'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { gunzipSync } from 'node:zlib'
import { DataCache } from '../packages/blessjs/src/cache.mjs'
import { compressionBudget, prepareBody, sendBody } from '../packages/blessjs/src/responses.mjs'

const url = 'https://example.test/shop'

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

test('medium gzip responses overlap by UTF-8 byte size, without delaying the first response', async () => {
  const req = { headers: { 'accept-encoding':'gzip' } }
  const threshold = 16 * 1024
  const compress = compressionBudget(24, 2 * threshold - 1)
  const prepare = text => prepareBody(req, text, { compress })
  const medium = 'é'.repeat(threshold / 2)
  const direct = prepare(medium)
  assert.equal(direct.encoding,'gzip')
  assert.equal(direct.decodedBytes,threshold)
  assert.equal(prepare('s'.repeat(threshold-1)).encoding,'gzip')
  const queued = prepare(medium)
  assert.ok(queued instanceof Promise)
  // Even one byte above the combined input budget forces the direct path.
  assert.deepEqual(prepare(medium),direct)
  assert.deepEqual(await queued,direct)
  await nextTurn()
  assert.deepEqual(prepare(medium),direct)
  assert.deepEqual(await prepare(medium),direct)
})

test('a burst of distinct private responses never queues more than the gzip job budget', async () => {
  const req = { headers: { 'accept-encoding':'br, gzip' } }
  const compress = compressionBudget()
  const pages = Array.from({length:48},(_,i)=>JSON.stringify({id:i,private:('visitor '+i+' ').repeat(2048)}))
  const replies = pages.map(text=>prepareBody(req,text,{compress}))
  // One direct response reserves the current turn. Busy readers can use
  // the remaining 23 slots. Overflow does not join or replace another job.
  assert.deepEqual(replies.map((r,i)=>r instanceof Promise),pages.map((_,i)=>i>0 && i<24))
  for (const [i,reply] of (await Promise.all(replies)).entries()) {
    assert.equal(reply.encoding,'gzip')
    assert.equal(reply.decodedBytes,Buffer.byteLength(pages[i]))
    assert.equal(gunzipSync(reply.body).toString(),pages[i])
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

test('large UTF-8 navigation bytes are tied to one live public entry and its byte budget', async () => {
  let now = 0
  const publicText = 'café & 雪 記録 '.repeat(2)
  const cache = new DataCache({now:()=>now,maxBytes:Buffer.byteLength(publicText)*4096+8192})
  const first = await read(cache, publicText)
  const original = send(cache,first,'identity')
  assert.equal(original.encoding,'identity')
  const saved = cache.identity.get(first.entry)
  assert.equal(saved.body.buffer.byteLength,original.bodyBytes)
  assert.equal(cache.bytes,first.entry.bytes+original.bodyBytes)
  const payload = '{"build":"v1","data":'+first.json+'}'
  const reuse = await read(cache,'other')
  assert.equal(prepareBody({headers:{'accept-encoding':'gzip;q=0'}},payload,
    {cache,entry:reuse.entry}).body,saved.body)
  const small = send(cache,reuse)
  assert.equal(small.encoding,'gzip')
  assert.equal(cache.bytes,first.entry.bytes+original.bodyBytes+small.bodyBytes)
  for (const headers of [{cookie:''},{authorization:'x'},{'x-id':'private'},{range:'bytes=0-10'}]) {
    const privateRead = await read(cache,'personal data',headers)
    assert.equal(privateRead.entry,undefined)
    send(cache,privateRead,'identity')
    assert.equal(cache.identity.size,1)
  }
  // The optional identity copy yields before the gzip copy or the loader.
  const fill = await cache.read('second',5,new Request(url),()=>({json:'1'.repeat(16000)}))
  assert.equal(cache.identity.size,0)
  assert.equal(cache.compressed.size,1)
  assert.equal(cache.entries.get(url),first.entry)
  assert.equal(cache.bytes,first.entry.bytes+small.bodyBytes+fill.entry.bytes)
  cache.evict('second')
  send(cache,reuse,'identity')
  assert.equal(cache.identity.size,1)
  now = 1000
  const newer = await read(cache,publicText)
  assert.notEqual(newer.entry,first.entry)
  send(cache,first,'identity')
  assert.equal(cache.identity.size,0)
  send(cache,newer,'identity')
  assert.equal(cache.identity.size,1)
  cache.clear()
  send(cache,newer,'identity')
  assert.equal(cache.identity.size,0)
  assert.equal(cache.bytes,0)
})
