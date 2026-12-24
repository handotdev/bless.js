// One global environment per embedded JS context, before application modules or
// React initialize. Do not snapshot environment variables on the build machine.
import { native, DOMException, AbortController, AbortSignal, TextEncoder, TextDecoder, crypto, timer } from './web-base.mjs'
import { URL, URLSearchParams } from './web-url.mjs'
import { Buffer, atob, btoa } from './shims/buffer.mjs'
import process from './shims/process.mjs'
import { ReadableStream } from './web-streams.mjs'
import { Headers, Request, Response, fetch } from './web-http.mjs'

function log(...args) {
  native.log(args.map(value => {
    try { return typeof value === 'object' ? JSON.stringify(value) : String(value) }
    catch { return '[unprintable]' }
  }).join(' '))
}

Object.assign(globalThis, {
  URL, URLSearchParams, Headers, Request, Response, fetch, ReadableStream,
  AbortController, AbortSignal, DOMException, TextEncoder, TextDecoder, crypto,
  setTimeout:timer, clearTimeout:id => { if (Number.isInteger(id)) native.cancelTimer(id) },
  queueMicrotask:fn => { Promise.resolve().then(fn) },
  performance:{now:() => native.now()},
  console:{log, info:log, warn:log, error:log, debug:log},
  process, Buffer, atob, btoa, global:globalThis
})
