import test from 'node:test'
import assert from 'node:assert/strict'
import { isProxy } from 'node:util/types'
import { encodeLoader, escapeJSON, serialize } from '../packages/blessjs/src/serialize.mjs'

test('large text leaves produce the exact JSON bytes on either side of both cutoffs', () => {
  const fragments = ['plain', '"', '\\', 'étude', '雪', '💞', '\ud800', '\udfff', '\u2028', '\u2029',
    '&&</script><script>', ...Array.from({length:32},(_,i)=>String.fromCharCode(i))]
  const check = data => {
    const expected = JSON.stringify(data)
    for (const render of [false,true]) {
      const result = encodeLoader(data,render,isProxy)
      assert.equal(result.json,expected)
      assert.equal(escapeJSON(result.json).includes('<'),false)
      assert.deepEqual(result.data,render ? JSON.parse(expected) : undefined)
    }
  }
  for (const fragment of fragments) {
    const s = 'a'.repeat(8192) + fragment + 'z'.repeat(128)
    check(s)
    check({['__proto__']:[{['"\n'+fragment]:s},s], toJSON:false, empty:[], value:null, 3:'third'})
  }
  for (const length of [8191,8192,8193]) {
    for (const n of [127,128,129]) {
      const list = Array.from({length:n},(_,i)=>i===3 ? {text:'x'.repeat(length)} : i)
      check(list)
      check({ ...list })
    }
  }
})

test('large text encoding never revisits the original record or an inherited JSON hook', () => {
  const long = 'x'.repeat(16000)
  let reads = 0
  const row = new Proxy({title:long},{
    get() { assert.fail('read application property') },
    getOwnPropertyDescriptor(target,key) {
      reads++
      return Object.getOwnPropertyDescriptor(target,key)
    }
  })
  const saved = Object.getOwnPropertyDescriptor(Object.prototype,'toJSON')
  try {
    Object.defineProperty(Object.prototype,'toJSON',{configurable:true,value(){assert.fail('inherited hook ran')}})
    const { json, data } = encodeLoader({list:[row],body:long},true,isProxy)
    assert.equal(reads,1)
    assert.equal(json,'{"list":[{"title":"'+long+'"}],"body":"'+long+'"}')
    assert.deepEqual(data,JSON.parse(json))
  } finally {
    if (saved) Object.defineProperty(Object.prototype,'toJSON',saved)
    else delete Object.prototype.toJSON
  }
})

test('the Node record lookup preserves all own fields and observes proxy keys once', () => {
  for (const render of [false, true]) {
    const encode = value => encodeLoader(value, render, isProxy)
    const traps = []
    const row = JSON.parse('{"__proto__":"ok","constructor":2,"toJSON":false}')
    const proxied = new Proxy(row, {
      ownKeys(target) { traps.push('keys'); return Reflect.ownKeys(target).reverse() },
      getOwnPropertyDescriptor(target, key) {
        traps.push(key)
        return Object.getOwnPropertyDescriptor(target, key)
      },
      get() { assert.fail('an application property was read') }
    })
    const input = [Object.freeze(row), proxied, Object.assign(Object.create(null), row)]
    const expected = [{ ...row }, { toJSON:false, constructor:2, ['__proto__']:'ok' }, { ...row }]
    assert.deepEqual(encode(input), { json:JSON.stringify(expected), data:render ? expected : undefined })
    assert.deepEqual(traps, ['keys', 'toJSON', 'constructor', '__proto__'])

    // Length can be last even when a proxy has reordered the indices.
    const order = []
    const reordered = new Proxy(['a', 'b'], {
      ownKeys() { order.push('keys'); return ['1', '0', 'length'] },
      getOwnPropertyDescriptor(target, key) {
        order.push(key)
        return Object.getOwnPropertyDescriptor(target, key)
      },
      get() { assert.fail('an array value was read') }
    })
    assert.equal(encode(reordered).json, '["a","b"]')
    assert.deepEqual(order, ['keys', 'length', '1', '0'])

    const hidden = Object.defineProperty({ id:1 }, 'extra', { value:true })
    const getter = { id:1, get price() { assert.fail('accessor ran') } }
    for (const invalid of [hidden, getter, { id:1, [Symbol('extra')]:true }]) {
      assert.throws(() => encode([{ id:1 }, invalid]), /load\(\) returned .* at data\[1\]/)
    }
  }
})

test('local render gets a detached copy with the same values and prototypes as hydration', () => {
  const row = Object.assign(Object.create(null), JSON.parse('{"__proto__":"one","constructor":"two","toJSON":3}'))
  const input = { rows: [row, row], flags: [true, false, 0, null, 'Crème 雪', '\ud800'] }
  const { json, data } = encodeLoader(input, true)
  assert.equal(json, JSON.stringify(input))
  assert.deepEqual(data, JSON.parse(json))
  assert.notEqual(data, input)
  assert.notEqual(data.rows, input.rows)
  assert.notEqual(data.rows[0], row)
  assert.notEqual(data.rows[0], data.rows[1])
  data.rows[0].constructor = 'changed during render'
  assert.equal(data.rows[1].constructor, 'two')
  assert.equal(row.constructor, 'two')
  assert.equal(encodeLoader(input, true).json, json)
  assert.deepEqual(encodeLoader(input, false), {json, data: undefined})
  for (const value of [null, false, '', 0, 1.25, [], {}])
    assert.deepEqual(encodeLoader(value, true), { json: JSON.stringify(value), data: value })
})

test('render and JSON-only snapshots avoid application getters and inherited JSON hooks', () => {
  const untouched = { get() { assert.fail('Read the original value instead of its descriptor') } }
  const row = new Proxy({ label: 'one' }, untouched)
  const rows = new Proxy([row], untouched)
  const saved = Object.getOwnPropertyDescriptor(Object.prototype, 'toJSON')
  try {
    Object.defineProperty(Object.prototype, 'toJSON', {
      configurable: true, value() { throw Error('Inherited hook ran') }
    })
    const local = encodeLoader(rows, true)
    assert.equal(local.json, '[{"label":"one"}]')
    assert.equal(local.data[0].label, 'one')
    assert.equal(serialize(rows), local.json)
  } finally {
    if (saved) Object.defineProperty(Object.prototype, 'toJSON', saved)
    else delete Object.prototype.toJSON
  }
})

test('both render paths enforce dense arrays, plain records, precise paths and a bounded depth', () => {
  const hole = new Array(1)
  hole.extra = 'one'
  const computed = Object.defineProperty([], '0', { enumerable: true, get() { assert.fail('Getter ran') } })
  const cycle = { next: null }
  cycle.next = cycle
  let limit = 1
  for (let i = 0; i < 96; i++) limit = [limit]
  for (const render of [false, true]) for (const detect of [undefined, isProxy]) {
    const encode = value => encodeLoader(value, render, detect)
    assert.equal(encode(limit).json, JSON.stringify(limit))
    assert.throws(() => encode([limit]), /deeply nested/)
    assert.throws(() => encode({ rows: [{ score: -0 }] }), /non-JSON number at data\.rows\[0\]\.score/)
    assert.throws(() => encode({ rows: [cycle] }), /cycle at data\.rows\[0\]\.next/)
    for (const value of [hole, computed, new Array(3), Object.assign([], { note: true }),
      { [Symbol('private')]: 1 }, new Date(), NaN, Infinity, 2n, undefined, { toJSON() {} }])
      assert.throws(() => encode(value), /load\(\) returned/)
  }
})
