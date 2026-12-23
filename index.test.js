import assert from 'node:assert/strict'
import test from 'node:test'
import { status } from 'blessjs'

test('blessjs identifies itself as preliminary', () => {
  assert.equal(status, 'preliminary')
})
