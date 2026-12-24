// One global environment per embedded JS context, before application modules or
// React initialize. Do not snapshot environment variables on the build machine.
import { native, DOMException, AbortController, AbortSignal, TextEncoder, TextDecoder, crypto, timer } from './web-base.mjs'
import { URL, URLSearchParams } from './web-url.mjs'
import { ReadableStream } from './web-streams.mjs'
import { Headers, Request, Response, fetch } from './web-http.mjs'

function log(...args) {
  native.log(args.map(value => {
    try { return typeof value === 'object' ? JSON.stringify(value) : String(value) }
    catch { return '[unprintable]' }
  }).join(' '))
}

const env = new Proxy(Object.create(null), {
  get(_, key) {
    if (key === 'NODE_ENV') return 'production'
    if (typeof key === 'string' && key && !/[\0=]/.test(key)) return native.env(key)
  },
  set() { throw new TypeError('Standalone environment variables are read-only.') }
})

Object.assign(globalThis, {
  URL, URLSearchParams, Headers, Request, Response, fetch, ReadableStream,
  AbortController, AbortSignal, DOMException, TextEncoder, TextDecoder, crypto,
  setTimeout:timer, clearTimeout:id => { if (Number.isInteger(id)) native.cancelTimer(id) },
  queueMicrotask:fn => { Promise.resolve().then(fn) },
  performance:{now:() => native.now()},
  console:{log, info:log, warn:log, error:log, debug:log},
  process:{env,pid:native.pid},
  // DataCache accounts serialized, UTF-8 encoded JSON against its byte budget.
  Buffer:{byteLength(value, encoding = 'utf8') {
    if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) return value.byteLength
    if (typeof value !== 'string' || !/^utf-?8$/i.test(encoding))
      throw new TypeError('Standalone byteLength accepts UTF-8 text or bytes.')
    return native.encode(value).byteLength
  }}
})
