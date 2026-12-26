// An opted-in loader may use its URL, path parameters and abort signal.
// Identity-bearing requests take the fresh path. Shared loaders receive a
// headerless Request, and no response with application headers is ever stored.
const anonymous = new Set([
  'host','accept','accept-encoding','accept-language','cache-control','pragma','user-agent',
  'referer','priority','dnt','sec-gpc','upgrade-insecure-requests','sec-ch-ua','sec-ch-ua-mobile',
  'sec-ch-ua-platform','sec-fetch-dest','sec-fetch-mode','sec-fetch-site','sec-fetch-user'
])

// These exact fields are already discarded by both request adapters. A
// proxy may append them to every visit. Never use them to infer a host,
// user or scheme, and never match an entire prefix such as x-forwarded-.
const forwarding = new Set([
  'forwarded','x-real-ip','x-forwarded-for','x-forwarded-host','x-forwarded-port','x-forwarded-proto'
])

// Check incoming fields before stripping framework and proxy headers. Only
// exact, anonymous reads may skip the server loader. A custom identity field
// is private even if it has an empty value.
export function publicRead(req) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false
  for (const name of Object.keys(req.headers)) {
    if (name === 'connection' || name === 'x-vessel-build' || forwarding.has(name) ||
        (name === 'content-length' && req.headers[name] === '0')) continue
    if (name === 'cache-control' || name === 'pragma' || !anonymous.has(name)) return false
  }
  return true
}

// Cookie and authorization fields are private even when their value is empty.
// The direct HTTP adapter uses lowercase keys. Fetch and standalone use Headers.
export function hasCredentials(headers) {
  const has = name => typeof headers.has === 'function' ? headers.has(name) : Object.hasOwn(headers, name)
  return has('cookie') || has('authorization') || has('proxy-authorization')
}

// CDN policies can take precedence over Cache-Control. They must never make
// a private representation public, even when set by an application loader.
export function isSharedCacheHeader(name) {
  return name === 'cache-control' || name === 'surrogate-control' ||
    name === 'cdn-cache-control' || name.endsWith('-cdn-cache-control')
}

export function privacyReason(headers, method = 'GET') {
  if (method !== 'GET') return 'non-GET request'
  if (headers.has('cookie')) return 'Cookie'
  if (headers.has('authorization') || headers.has('proxy-authorization')) return 'Authorization'
  if (headers.has('range')) return 'Range'
  if (/\b(?:private|no-cache|no-store|max-age\s*=\s*"?0+)\b/i.test(headers.get('cache-control') || '') ||
      /\bno-cache\b/i.test(headers.get('pragma') || '')) return 'request cache control'
  // Identity conventions are open-ended. A header outside this small set
  // always takes the private path, regardless of its name or prefix.
  for (const [key] of headers) if (!anonymous.has(key)) return 'custom request headers'
  return null
}

export function pendingFor(promise, signal, release) {
  if (signal.aborted) { release(); return Promise.reject(signal.reason) }
  return new Promise((resolve, reject) => {
    let done = false
    const finish = (fn, value) => {
      if (done) return
      done = true
      signal.removeEventListener('abort', abort)
      release()
      fn(value)
    }
    const abort = () => finish(reject, signal.reason)
    signal.addEventListener('abort', abort, { once: true })
    promise.then(value => finish(resolve, value), error => finish(reject, error))
  })
}

export class DataCache {
  entries = new Map()
  compressed = new Map()
  identity = new Map()
  pending = new Map()
  bytes = 0
  epoch = 0

  constructor({ maxEntries = 512, maxBytes = 16 * 1024 * 1024, now = () => performance.now() } = {}) {
    this.maxEntries = maxEntries
    this.maxBytes = maxBytes
    this.now = now
  }

  clear() {
    this.epoch++
    this.entries.clear()
    this.compressed.clear()
    this.identity.clear()
    this.pending.clear()
    this.bytes = 0
  }

  // A production navigation is just immutable build metadata and public
  // loader JSON. Keep only the encoded bytes, tied to this exact entry.
  rememberGzip(entry, body, decodedBytes) {
    if (this.entries.get(entry.key) !== entry || this.compressed.has(entry) ||
        body.length >= entry.bytes || this.bytes + body.length > this.maxBytes) return
    // A small zlib result can otherwise retain its entire output slab.
    this.compressed.set(entry, { body: Uint8Array.from(body), decodedBytes })
    this.bytes += body.length
  }

  // Reuse the exact UTF-8 bytes of large public navigation responses only.
  // Never retain a pooled backing buffer or displace a loader entry for this.
  rememberIdentity(entry, body) {
    if (entry.bytes < 16384 || this.entries.get(entry.key) !== entry || this.identity.has(entry) ||
        body.buffer.byteLength !== body.length || this.bytes + body.length > this.maxBytes) return
    this.identity.set(entry, { body, decodedBytes:body.length, encoding:'identity' })
    this.bytes += body.length
  }

  dropEncoding(encodings, entry) {
    const saved = encodings.get(entry)
    if (!saved) return
    this.bytes -= saved.body.length
    encodings.delete(entry)
  }

  evict(key) {
    const entry = this.entries.get(key)
    this.dropEncoding(this.identity, entry)
    this.dropEncoding(this.compressed, entry)
    if (entry) this.bytes -= entry.bytes
    this.entries.delete(key)
  }

  async read(key, seconds, request, run) {
    const signal = request.signal
    const fresh = async reason => ({ ...await run(signal, false), decision: seconds ? 'bypass' : 'fresh', reason })
    if (!seconds) return fresh('no shared policy')
    const privateReason = privacyReason(request.headers, request.method)
    if (privateReason) return fresh(privateReason)
    signal.throwIfAborted()
    const hit = this.entries.get(key)
    if (hit && hit.expiry > this.now()) {
      this.entries.delete(key)
      this.entries.set(key, hit)
      return { json: hit.json, entry: hit, decision: 'hit', reason: 'public data within TTL', expiresIn: Math.ceil((hit.expiry - this.now()) / 1000) }
    }
    if (hit) this.evict(key)
    let entry = this.pending.get(key)
    const joined = Boolean(entry)
    if (!entry) {
      if (this.pending.size >= this.maxEntries) return fresh('pending limit')
      const epoch = this.epoch
      entry = { controller: new AbortController(), observers: 0, done: false }
      this.pending.set(key, entry)
      entry.promise = Promise.resolve().then(() => {
        entry.controller.signal.throwIfAborted()
        return run(entry.controller.signal, true)
      }).then(result => {
        const { json, headers } = result
        const bytes = Buffer.byteLength(json)
        const blocked = headers && !headers.keys().next().done ? 'loader set response headers' :
          epoch !== this.epoch ? 'invalidated during load' : entry.controller.signal.aborted ? 'cancelled' :
          bytes > this.maxBytes ? 'data exceeds cache budget' : null
        if (blocked) return { ...result, decision: 'bypass', reason: blocked }
        // Always sacrifice optional encodings before evicting reusable data.
        while (this.identity.size && this.bytes + bytes > this.maxBytes)
          this.dropEncoding(this.identity, this.identity.keys().next().value)
        while (this.compressed.size && this.bytes + bytes > this.maxBytes)
          this.dropEncoding(this.compressed, this.compressed.keys().next().value)
        while (this.entries.size >= this.maxEntries || this.bytes + bytes > this.maxBytes)
          this.evict(this.entries.keys().next().value)
        const stored = { key, json, bytes, expiry: this.now() + seconds * 1000 }
        this.entries.set(key, stored)
        this.bytes += bytes
        return { json, entry: stored, decision: 'miss', reason: hit ? 'expired' : 'empty public key', expiresIn: seconds }
      }).finally(() => {
        entry.done = true
        if (this.pending.get(key) === entry) this.pending.delete(key)
      })
    }
    entry.observers++
    const release = () => {
      entry.observers--
      if (entry.observers === 0 && !entry.done) {
        // Abort listeners run synchronously and can start a replacement read.
        if (this.pending.get(key) === entry) this.pending.delete(key)
        entry.controller.abort()
      }
    }
    try {
      const result = await pendingFor(entry.promise, signal, release)
      if (!joined) return result
      if (result.decision === 'bypass') return fresh(result.reason)
      return { ...result, decision: 'coalesced', reason: 'shared an in-flight load' }
    } catch (error) {
      if (joined && !signal.aborted) return fresh('first request did not produce reusable data')
      throw error
    }
  }
}
