import { promisify } from 'node:util'
import { gzip, gzipSync } from 'node:zlib'
import { acceptsGzip } from './assets.mjs'
import { hasCredentials, isSharedCacheHeader } from './cache.mjs'
import { problemDetails, problemDocument } from './document.mjs'
import { escapeHTML, escapeJSON } from './serialize.mjs'

const ignored = new Set(['connection', 'content-length', 'transfer-encoding', 'keep-alive', 'te', 'trailer', 'upgrade'])
export const navigation = req => req.headers.accept === 'application/vnd.bless+json' || req.headers.accept === 'application/vnd.vessel+json'

export function outgoing(res, headers, allowCachePolicy = false) {
  if (!headers) return
  for (const [key, value] of headers) {
    if (key === 'x-vessel-request-id' && res.hasHeader(key)) continue
    if (!allowCachePolicy && isSharedCacheHeader(key)) continue
    if (!ignored.has(key) && key !== 'set-cookie' && !key.startsWith('x-bless-')) res.setHeader(key, value)
  }
  const cookies = headers.getSetCookie()
  if (cookies.length) res.setHeader('Set-Cookie', cookies)
}

const zip = promisify(gzip)
const level = 4

// Keep small replies and the first compression in an idle turn synchronous.
// Overlapping medium-sized pages can otherwise hold up unrelated renders.
// The limits count both queued and running inputs, before compression.
export function compressionBudget(maxJobs = 24, maxBytes = 8 * 1024 * 1024) {
  let jobs = 0, bytes = 0
  return raw => {
    const size = raw.length
    if (size < 16 * 1024 || jobs >= maxJobs || bytes + size > maxBytes) return
    if (!jobs) {
      jobs++
      setImmediate(() => { jobs-- }).unref()
      return
    }
    jobs++
    bytes += size
    return zip(raw, { level }).finally(() => { jobs--; bytes -= size })
  }
}

export function prepareBody(req, text, { cache, entry, compress } = {}) {
  const accept = req.headers['accept-encoding']
  const gzip = entry ? acceptsGzip(accept) : undefined
  const identity = entry && cache.identity.get(entry)
  if (gzip) {
    const saved = cache.compressed.get(entry)
    if (saved) return { ...saved, encoding:'gzip', reused:true }
  } else if (identity) return identity
  const raw = identity?.body ?? Buffer.from(text)
  const decodedBytes = raw.length
  if (decodedBytes < 1024 || !(gzip ?? acceptsGzip(accept))) {
    if (entry) cache.rememberIdentity(entry, raw)
    return { body: raw, decodedBytes, encoding: 'identity' }
  }
  // Finish a reusable encoding once before another observer can start it.
  const work = !entry && compress?.(raw)
  if (work) return work.then(body => ({ body, decodedBytes, encoding: 'gzip' }))
  const body = gzipSync(raw, { level })
  if (entry) cache.rememberGzip(entry, body, decodedBytes)
  return { body, decodedBytes, encoding: 'gzip' }
}

// An upload can still be writing when the server rejects its length. Closing
// a socket with unread bytes can turn a complete 413 into a client-side reset.
// Send the response immediately, then discard a bounded amount of in-flight
// data without buffering it or routing the request to application code.
function refuseUpload(req, res, body) {
  res.shouldKeepAlive = false
  res.write(body)
  let remaining = 2 * 1024 * 1024
  const timer = setTimeout(finish, 150).unref()
  function discard(chunk) {
    remaining -= chunk.length
    if (remaining <= 0) finish()
  }
  function finish() {
    clearTimeout(timer)
    req.off('data', discard)
    req.off('end', finish)
    res.off('close', finish)
    if (!res.destroyed && !res.writableEnded) res.end()
  }
  req.once('end', finish)
  res.once('close', finish)
  req.on('data', discard)
  req.resume()
}

export function sendBody(req, res, status, { body, decodedBytes, encoding }, asJSON = false) {
  if (res.destroyed || res.writableEnded) return
  const vary = res.getHeader('Vary')
  const fields = vary && new Set(['Accept', 'Accept-Encoding', ...String(vary).split(/,\s*/).filter(Boolean)])
  res.setHeader('Vary', fields ? [...fields].join(', ') : 'Accept, Accept-Encoding')
  res.setHeader('Content-Type', asJSON ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8')
  if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store')
  if (encoding === 'gzip') res.setHeader('Content-Encoding', encoding)
  res.statusCode = status
  res.setHeader('Content-Length', body.length)
  if (status === 413 && !req.complete && req.method !== 'HEAD') refuseUpload(req, res, body)
  else res.end(req.method === 'HEAD' ? undefined : body)
  return { decodedBytes, encoding, bodyBytes:req.method==='HEAD' ? 0 : body.length }
}

export function send(req, res, status, text) {
  return sendBody(req, res, status, prepareBody(req, text))
}

export function json(req, res, status, value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return sendBody(req, res, status, prepareBody(req, text), true)
}

export async function webResponse(req, res, response, record, progress) {
  if (!(response instanceof Response)) throw new TypeError('An API handler must return a Response.')
  const commit = () => {
    res.statusCode = response.status
    const personal = hasCredentials(req.headers) || response.headers.has('set-cookie')
    outgoing(res, response.headers, !personal)
    if (personal) res.setHeader('Cache-Control', 'private, no-store')
    else if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store')
    record(response.status)
  }
  if (!response.body || req.method === 'HEAD') {
    await response.body?.cancel()
    if (res.destroyed || res.writableEnded) return
    commit()
    return res.end()
  }
  // Read the Web stream directly. A fault before the first byte can still
  // produce a traced 500. After that, interruption must truncate the stream.
  const reader = response.body.getReader()
  let wake
  function disconnect() {
    wake?.()
    reader.cancel().catch(()=>{})
  }
  res.once('close', disconnect)
  try {
    let empty = 0
    while (true) {
      const { done, value } = await reader.read()
      if (res.destroyed || res.writableEnded) return
      if (done) {
        if (!res.headersSent) commit()
        return res.end()
      }
      if (!(value instanceof Uint8Array)) throw new TypeError('Expected bytes in a Response stream.')
      if (!value.byteLength) {
        // Even a synchronously empty producer must yield to the deadline.
        if (++empty % 64 === 0) await new Promise(resolve => setImmediate(resolve))
        continue
      }
      if (!res.headersSent) commit()
      const ready = res.write(value)
      progress?.(value.byteLength)
      if (!ready) {
        await new Promise(resolve=>{wake=resolve;res.once('drain',resolve)})
        res.off('drain',wake)
        wake = undefined
        if (res.destroyed || res.writableEnded) return
      }
    }
  } catch (error) {
    disconnect()
    throw error
  } finally {
    res.off('close', disconnect)
    reader.releaseLock()
  }
}

export function problem(req, res, status, hint, devId, overlay) {
  if (res.destroyed || res.writableEnded) return
  if (res.headersSent) return res.destroy()
  const error = problemDetails(status, hint)
  const issues = devId && overlay?.issues?.length ? overlay.issues : undefined
  if (navigation(req)) return json(req, res, status, { error, issues })
  if (issues && overlay.boot) {
    const state = escapeJSON(JSON.stringify({ static: true, edit: devId, issues, submitted: req.method === 'POST' || undefined }))
    const scripts = `<script id="__bless" type="application/json">${state}</script><script type="module" src="${escapeHTML(overlay.boot)}"></script>`
    return send(req, res, status, problemDocument(error, scripts))
  }
  const recover = req.method === 'POST' ? 'location.replace(location.origin+location.pathname+location.search)' : 'location.reload()'
  const watch = devId ? `<script type="module">const id=${escapeJSON(JSON.stringify(devId))},url='/_bless/dev?since='+encodeURIComponent(id);fetch(url).then(r=>r.json()).then(function check(x){if(x.closed)return;if(x.id!==id)${recover};else fetch(url).then(r=>r.json()).then(check)}).catch(()=>{})</script>` : ''
  send(req, res, status, problemDocument(error, watch))
}

export function methodError(req, res, methods) {
  res.setHeader('Allow', methods.join(', '))
  return problem(req, res, 405)
}

export { htmlDocument } from './document.mjs'
