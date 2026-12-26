import { renderToReadableStream } from 'react-dom/server'
import { isPromise, isProxy } from 'node:util/types'
import { pendingFor } from './cache.mjs'
import { documentEnd, leadingMetadata } from './document.mjs'
import { encodeLoader, escapeHTML, escapeJSON, serialize } from './serialize.mjs'

// A streaming loader may start independent reads and return their promises
// as top-level fields. Give React stable promises and a separate, immutable
// snapshot for hydration. Do not execute getters or traverse proxies twice.
export function deferredLoader(value, signal, cached) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || isProxy(value)) return
  const proto = Object.getPrototypeOf(value)
  if (proto !== Object.prototype && proto !== null) return
  const fields = Object.getOwnPropertyDescriptors(value)
  const pending = new Map()
  for (const key of Object.keys(fields)) {
    const field = fields[key]
    if (!isPromise(field.value)) continue
    const job = Promise.resolve(field.value)
    // A sibling may fail validation or the request may be abandoned.
    job.catch(() => {})
    pending.set(key, job)
    field.value = null
  }
  if (!pending.size) return
  signal.throwIfAborted()
  if (cached) throw new TypeError('Deferred data cannot use a shared cache. Await the values or remove the cache export.')
  const { data, json } = encodeLoader(Object.create(proto, fields), true, isProxy)
  const snapshot = JSON.parse(json)
  const work = []
  for (const [key, job] of pending) {
    const field = job.then(result => {
      signal.throwIfAborted()
      const encoded = encodeLoader(result, true, isProxy)
      snapshot[key] = JSON.parse(encoded.json)
      return encoded.data
    })
    data[key] = field
    work.push(field)
  }
  const ready = pendingFor(Promise.all(work), signal, () => {}).then(() => serialize(snapshot))
  ready.catch(() => {})
  return { data, keys:serialize([...pending.keys()]), ready }
}

// Keep exactly the same React root as hydrateRoot. Adding document siblings
// to the server tree would change React's useId paths. Only the leading
// metadata may need to span chunks. Never decode and re-encode the body.
export function framePage(start, snapshot, nonce, check) {
  const attribute = nonce ? ' nonce="' + escapeHTML(nonce) + '"' : ''
  let opened = false, pending
  function open(output, final) {
    const text = pending?.toString() ?? ''
    const head = text.match(leadingMetadata)?.[0] ?? ''
    const rest = text.slice(head.length)
    if (!final && text.length < 65536 &&
        (!rest || /^<(?:title>[^<]*(?:<\/?[a-z]*)?|(?:meta|link) [^>]*|[a-z]*)$/i.test(rest))) return
    output.enqueue(Buffer.from(start(head, attribute)))
    const used = Buffer.byteLength(head)
    if (pending?.length > used) output.enqueue(pending.subarray(used))
    pending = undefined
    opened = true
  }
  return new TransformStream({
    transform(chunk, output) {
      check()
      if (opened) return output.enqueue(chunk)
      const bytes = Buffer.from(chunk.buffer, chunk.byteOffset, chunk.byteLength)
      pending = pending ? Buffer.concat([pending, bytes]) : bytes
      open(output, false)
    },
    async flush(output) {
      const state = typeof snapshot === 'function' ? await snapshot() : snapshot
      check()
      if (!opened) open(output, true)
      output.enqueue(Buffer.from(documentEnd(escapeJSON(state), attribute)))
    }
  })
}

export async function streamPage(tree, start, snapshot, nonce, signal) {
  let failure
  const check = () => {
    signal.throwIfAborted()
    if (failure) throw failure
  }
  const content = await renderToReadableStream(tree, {
    nonce, signal,
    // Never let React include private error messages from a failed boundary
    // in HTML. The caller can still use the error page before commitment.
    onError(error) { failure ??= error || new Error('Page render failed.') }
  })
  content.allReady.catch(() => {})
  return content.pipeThrough(framePage(start, snapshot, nonce, check))
}
