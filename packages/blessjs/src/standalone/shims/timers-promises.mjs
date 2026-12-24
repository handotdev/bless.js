import { native, timer } from '../web-base.mjs'

export function setTimeout(ms = 1, value, { signal } = {}) {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted()
    const id = timer(() => {
      signal?.removeEventListener('abort', cancel)
      resolve(value)
    }, ms)
    function cancel() {
      native.cancelTimer(id)
      reject(signal.reason)
    }
    signal?.addEventListener('abort', cancel, { once:true })
  })
}
