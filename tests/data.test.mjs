import test from 'node:test'
import assert from 'node:assert/strict'
import { DataCache } from '../packages/blessjs/src/cache.mjs'
import { encodeLoader, serialize, escapeJSON } from '../packages/blessjs/src/serialize.mjs'
import { setTimeout as wait } from 'node:timers/promises'

const dataSnapshot = input => encodeLoader(input,true)
const url = 'http://localhost/records/blue-hour'
const request = (headers, signal) => new Request(url, { headers, signal })

test('JSON round trip is safe inside an HTML script data element', () => {
  const shared = { value: '</script><script>alert("no")</script>&\u2028\u2029' }
  const data = { a: shared, b: [null, true, false, 0, 1.2, shared] }
  const escaped = escapeJSON(serialize(data))
  assert.doesNotMatch(escaped,/[<>&\u2028\u2029]/)
  assert.deepEqual(JSON.parse(escaped),data)
})

test('large hydration snapshots preserve literal escapes and encode each script-sensitive character', () => {
  const replacements = [
    ['<', '\\u003c'], ['>', '\\u003e'], ['&', '\\u0026'], ['\u2028', '\\u2028'], ['\u2029', '\\u2029']
  ]
  for (const length of [1023, 1024, 1025, 65_536]) {
    for (const [ch, encoded] of replacements) {
      const filler = 'x'.repeat(length - 3)
      for (const [left, right] of [[filler, ''], ['', filler]]) {
        const json = JSON.stringify(left + ch + right)
        assert.equal(json.length, length)
        assert.equal(escapeJSON(json), '"' + left + encoded + right + '"')
      }
    }
  }
  const plain = JSON.stringify(['Café'.repeat(2048), '音楽📀', '\\u003c', '\\u2028', '\\u0026'])
  assert.equal(escapeJSON(plain), plain)
  const text = '</script>&\u2028\u2029'.repeat(4096)
  const result = escapeJSON(JSON.stringify(text))
  assert.doesNotMatch(result, /[<>&\u2028\u2029]/)
  assert.equal(JSON.parse(result), text)
})

test('unsupported, lossy, cyclic and computed values fail before hydration', () => {
  const cycle = {}; cycle.loop = cycle
  const getter = { get unsafe() { throw Error('getter ran') } }
  const array = [1,2]; array.more = 2
  for (const value of [new Date(), NaN, -0, Infinity, 5n, undefined, function(){}, Symbol(), new Map(), new Set(), new RegExp('a'),
    { a: undefined }, { [Symbol()]: 1 }, cycle, getter, new Array(2), array, Object.defineProperty({},'hidden',{value:1})]) {
    assert.throws(()=>serialize(value),/load\(\) returned/)
  }
})

test('snapshots read one set of data descriptors, including reordered array indices', () => {
  const inspected = []
  function inspect(value) {
    return new Proxy(value, {
      get() { assert.fail('Do not read the application object for length, toJSON or data') },
      ownKeys(target) {
        inspected.push('keys')
        return Reflect.ownKeys(target).reverse()
      },
      getOwnPropertyDescriptor(target, key) {
        inspected.push(key)
        return Object.getOwnPropertyDescriptor(target,key)
      }
    })
  }
  const row = JSON.parse('{"__proto__":"label","constructor":"name","toJSON":"ok"}')
  const value = inspect([inspect(row), 1])
  assert.deepEqual(JSON.parse(serialize(value)),[row,1])
  assert.deepEqual(inspected,['keys','length','1','0','keys','toJSON','constructor','__proto__'])
  const child = Object.assign(Object.create(null),{ id:42 })
  assert.equal(serialize([child,{child}]),'[{"id":42},{"child":{"id":42}}]')
})

test('sparse, extended or computed arrays cannot stand in for lists of JSON values', () => {
  for (const key of ['01','-0','+1','1.0','4294967295',' 1','toJSON',Symbol('secret')]) {
    const rows = [0,,2]
    rows[key] = 'extra'
    assert.throws(()=>serialize(rows),/array|symbol key/)
  }
  const computed = Object.defineProperty([1],0,{ get(){assert.fail('getter ran')} })
  assert.throws(()=>serialize(computed),/computed property/)
  const lying = new Proxy([0,1,2], {
    ownKeys:()=>['1','2','length'],
    getOwnPropertyDescriptor(target,key) {
      const item = Object.getOwnPropertyDescriptor(target,key)
      if (key === 'length') item.value = 2
      return item
    }
  })
  assert.throws(()=>serialize(lying),/extended array/)
})

test('JSON validation reports the full error path only for invalid values', () => {
  let value = true
  for (let i=0; i<96; i++) value = [value]
  assert.equal(serialize(value),JSON.stringify(value))
  assert.throws(()=>serialize({value}),/deeply nested data at data\.value(\[0\]){96}\./)
  assert.throws(()=>serialize({rows:[{items:[1,undefined]}]}),/undefined at data\.rows\[0\]\.items\[1\]\./)
  const cycle = { rows:[] }
  cycle.rows.push(cycle)
  assert.throws(()=>serialize(cycle),/cycle at data\.rows\[0\]\./)
})

test('render data is a detached, ordinary JSON tree and matches the bytes in the response',()=>{
  const nested=Object.assign(Object.create(null),{id:2})
  const input=JSON.parse('{"__proto__":{"secret":"label"},"constructor":"name","hasOwnProperty":false}')
  input.rows=[nested,nested]
  const {json,data}=dataSnapshot(input)
  assert.deepEqual(data,JSON.parse(json))
  assert.equal(Object.getPrototypeOf(data),Object.prototype)
  assert.equal(Object.getPrototypeOf(data.rows),Array.prototype)
  assert.equal(Object.getPrototypeOf(data.rows[0]),Object.prototype)
  assert.equal(data.secret,undefined)
  assert.equal(data.__proto__.secret,'label')
  data.rows[0].id=99
  assert.equal(nested.id,2)
  assert.equal(input.rows[1].id,2)
  assert.equal(data.rows[1].id,2)
  assert.equal(JSON.parse(json).rows[0].id,2)
})

test('inherited hooks and setters never run while preparing a response',()=>{
  const value=JSON.parse('{"rows":[{"privateLabel":"title"}]}')
  let calls=0, snapshot
  const fail=()=>{ calls++; throw new Error('inherited property read') }
  const hook={get:fail,configurable:true}
  try {
    Object.defineProperty(Array.prototype,'toJSON',hook)
    Object.defineProperty(Object.prototype,'toJSON',hook)
    Object.defineProperty(Object.prototype,'privateLabel',{get:fail,set:fail,configurable:true})
    snapshot=dataSnapshot(value)
  } finally {
    delete Array.prototype.toJSON
    delete Object.prototype.toJSON
    delete Object.prototype.privateLabel
  }
  assert.equal(calls,0)
  assert.deepEqual(snapshot,{json:JSON.stringify(value),data:value})
})

test('a descriptor that installs a later JSON hook cannot change a validated sibling',()=>{
  let calls=0, snapshot
  const row=new Proxy({last:0},{
    getOwnPropertyDescriptor(target,key) {
      Object.defineProperty(Object.prototype,'toJSON',{
        configurable:true,value(){ calls++; return 'unexpected' }
      })
      return Object.getOwnPropertyDescriptor(target,key)
    }
  })
  try { snapshot=dataSnapshot([{label:'before'},row]) }
  finally { delete Object.prototype.toJSON }
  assert.equal(calls,0)
  assert.equal(snapshot.json,'[{"label":"before"},{"last":0}]')
  assert.deepEqual(snapshot.data,JSON.parse(snapshot.json))
})

test('public cache coalesces 32 observers, respects full keys, bypasses identity and expires', async () => {
  let now = 0, count = 0
  const cache = new DataCache({ now:()=>now })
  const load = async () => { const n = ++count; await wait(2); return { json:String(n) } }
  const results = await Promise.all(Array.from({ length:32 },()=>cache.read(url,3,request(),load)))
  assert.equal(count,1)
  assert.equal(results.filter(r=>r.decision==='coalesced').length,31)
  assert.equal((await cache.read(url,3,request(),load)).decision,'hit')
  assert.equal((await cache.read(url+'?q=Z',3,request(),load)).json,'2')
  for (const headers of [{Cookie:'a=1'},{Authorization:'A'},{Range:'A'},{'X-User':'a'},{'Cache-Control':'no-cache'},
    {'Tenant-Id':'value'},{'Client-Cert':'value'},{Forwarded:'for=test'},{Pragma:'no-cache'},{'Cache-Control':'max-age=0'}])
    assert.equal((await cache.read(url,3,request(headers),load)).decision,'bypass')
  now = 3000
  assert.equal((await cache.read(url,3,request(),load)).reason,'expired')
  cache.clear()
  assert.equal((await cache.read(url,3,request(),load)).decision,'miss')
})

test('incoming cookie or application response headers never coalesce user data', async () => {
  const cache = new DataCache()
  let calls = 0
  const run = async () => {
    const n = ++calls
    await wait(4)
    return {json:String(n),headers:new Headers({'set-cookie':'session='+n})}
  }
  const results = await Promise.all([cache.read('x',60,request(),run),cache.read('x',60,request(),run)])
  assert.notEqual(results[0].json,results[1].json)
  assert.equal(cache.entries.size,0)
  assert.equal(cache.pending.size,0)
})

test('invalidation during a slow read cannot repopulate a newer cache generation',async()=>{
  const cache = new DataCache()
  const first = cache.read('a',5,request(),async()=>{await wait(30);return {json:'1'}})
  cache.clear()
  const current = async()=>({json:'2'})
  await cache.read('a',5,request(),current)
  assert.equal((await first).decision,'bypass')
  assert.equal((await cache.read('a',5,request(),current)).json,'2')
})

test('aborting one coalesced wait keeps the other read alive, last cancellation drops it',async()=>{
  const cache = new DataCache()
  const a = new AbortController(), b = new AbortController()
  let work
  const run = async signal => { work = signal;await wait(8,null,{signal});return {json:'1'} }
  const first = cache.read('a',5,request({},a.signal),run)
  const second = cache.read('a',5,request(),run)
  a.abort()
  await assert.rejects(first,{name:'AbortError'})
  assert.equal((await second).json,'1')
  assert.equal(work.aborted,false)
  const other = cache.read('b',5,request({},b.signal),run)
  await Promise.resolve()
  b.abort()
  await assert.rejects(other,{name:'AbortError'})
  assert.ok(work.aborted)
  assert.equal(cache.pending.size,0)
})

test('cache storage is bounded by entry count and serialized bytes',async()=>{
  const cache = new DataCache({maxEntries:2,maxBytes:4})
  const load = value=>async()=>({json:value})
  for(const key of ['aa','bb','cc']) await cache.read(key,10,request(),load(key))
  assert.equal(cache.bytes,4)
  assert.equal(cache.entries.size,2)
  assert.ok(!cache.entries.has('aa'))
  assert.equal((await cache.read('too large',10,request(),load('12345'))).decision,'bypass')
  assert.equal(cache.bytes,4)
})

test('last cancellation frees the slot before abort listeners retry the read', async () => {
  const cache = new DataCache({ maxEntries: 1 })
  const client = new AbortController()
  const old = Promise.withResolvers(), replacement = Promise.withResolvers()
  let retry, calls = 0
  const load = (_, shared) => {
    assert.equal(shared, true)
    calls++
    return replacement.promise
  }
  const first = cache.read(url, 60, request({}, client.signal), signal => {
    signal.addEventListener('abort', () => { retry = cache.read(url, 60, request(), load) })
    return old.promise
  })
  await Promise.resolve()
  const cancelled = assert.rejects(first, { name: 'AbortError' })
  client.abort()
  await cancelled
  assert.equal(calls, 1, 'the retry must start while the cancelled loader is still pending')
  old.resolve({ json: '1' })
  await new Promise(resolve => setImmediate(resolve))
  const follower = cache.read(url, 60, request(), load)
  replacement.resolve({ json: '2' })
  assert.equal((await retry).decision, 'miss')
  assert.equal((await follower).decision, 'coalesced')
  assert.equal((await cache.read(url, 60, request(), load)).json, '2')
  assert.equal(calls, 1)
})

test('a public load cancelled before dispatch never calls the loader', async () => {
  const cache = new DataCache()
  const client = new AbortController()
  let called = false
  const first = cache.read(url, 60, request({}, client.signal), () => {
    called = true
    return { json: '1' }
  })
  client.abort()
  await assert.rejects(first, { name: 'AbortError' })
  assert.equal(called, false)
  assert.equal(cache.pending.size, 0)
})
