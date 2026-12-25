import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeLoader, serialize } from '../packages/blessjs/src/serialize.mjs'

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
  for (const render of [false, true]) {
    const encode = value => encodeLoader(value, render)
    assert.equal(encode(limit).json, JSON.stringify(limit))
    assert.throws(() => encode([limit]), /deeply nested/)
    assert.throws(() => encode({ rows: [{ score: -0 }] }), /non-JSON number at data\.rows\[0\]\.score/)
    assert.throws(() => encode({ rows: [cycle] }), /cycle at data\.rows\[0\]\.next/)
    for (const value of [hole, computed, new Array(3), Object.assign([], { note: true }),
      { [Symbol('private')]: 1 }, new Date(), NaN, Infinity, 2n, undefined, { toJSON() {} }])
      assert.throws(() => encode(value), /load\(\) returned/)
  }
})
