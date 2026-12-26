import { strict as assert } from 'node:assert'
import test from 'node:test'
import { setTimeout as wait } from 'node:timers/promises'
import { onShutdown, shutdownScope } from '../packages/blessjs/src/shutdown.mjs'

test('shutdown hooks stay with their own app and each resource is released once', async () => {
  const a = shutdownScope(), b = shutdownScope()
  const released = []
  assert.throws(() => onShutdown(() => {}), /regular server/)
  await Promise.all([a.run(async () => {
    await wait(5)
    const end = () => { released.push('a') }
    onShutdown(end)
    onShutdown(end)
    const off = onShutdown(() => released.push('cancelled'))
    off()
    off()
  }), b.run(async () => {
    await Promise.resolve()
    onShutdown(async () => { await wait(5); released.push('b') })
  })])
  await Promise.all([a.close(), a.close()])
  assert.deepEqual(released, ['a'])
  assert.throws(() => a.run(() => onShutdown(() => {})), /regular server/)
  await b.close()
  assert.deepEqual(released, ['a','b'])
})

test('cleanup is concurrent, bounded, and never logs user errors', async t => {
  const log = []
  t.mock.method(console, 'error', message => log.push(message))
  const a = shutdownScope()
  let released = false
  a.run(() => {
    onShutdown(() => { throw Error('PRIVATE_URL') })
    onShutdown(async () => { await wait(2); released = true })
  })
  await a.close()
  assert(released)
  assert.match(log[0], /failed/)
  const b = shutdownScope(20)
  b.run(() => {
    onShutdown(() => new Promise(() => {}))
    onShutdown(() => { released = false })
  })
  await b.close()
  assert(!released)
  assert.match(log[1], /exceeded 20 ms/)
  assert.doesNotMatch(log.join(' '), /PRIVATE_URL/)
})
