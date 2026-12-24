import test from 'node:test'
import assert from 'node:assert/strict'
import {SharedDataCache} from '../../packages/blessjs/src/standalone/shared-cache.mjs'

test('a cancelled leader with a permanently pending promise leaves no shared-cache root', async () => {
  const previous = globalThis.__blessCacheEvent
  let next = 0
  const cache = new SharedDataCache({
    claim:() => ++next, leave:id => globalThis.__blessCacheEvent(id,true),
    publish:() => assert.fail('A pending load cannot publish a result')
  })
  try {
    for (let i=0;i<100;i++) {
      const caller = new AbortController()
      let sharedSignal
      const pending = cache.read('song',60,{signal:caller.signal,headers:new Headers()},signal=>{
        sharedSignal = signal
        return new Promise(()=>{})
      })
      await Promise.resolve()
      assert.equal(cache.controllers.size,1)
      caller.abort()
      await assert.rejects(pending,{name:'AbortError'})
      assert(sharedSignal.aborted)
      assert.equal(cache.controllers.size,0)
      assert.equal(cache.listeners.size,0)
    }
  } finally {
    if (previous === undefined) delete globalThis.__blessCacheEvent
    else globalThis.__blessCacheEvent = previous
  }
})
