import { performance } from 'node:perf_hooks'
import { promisify } from 'node:util'
import { gzip, gzipSync } from 'node:zlib'
import { acceptsGzip } from './assets.mjs'
import { hasCredentials, isSharedCacheHeader } from './cache.mjs'
import { problemDetails, problemDocument } from './document.mjs'
import { escapeHTML, escapeJSON } from './serialize.mjs'

const ignored = new Set(['connection', 'content-length', 'transfer-encoding', 'keep-alive', 'te', 'trailer', 'upgrade'])
export const navigation = req => req.headers.accept === 'application/vnd.bless+json'

export function outgoing(res, headers, allowCachePolicy = false) {
  if (!headers) return
  for (const [key, value] of headers) {
    if (!allowCachePolicy && isSharedCacheHeader(key)) continue
    if (!ignored.has(key) && key !== 'set-cookie' && !key.startsWith('x-bless-')) res.setHeader(key, value)
  }
  const cookies = headers.getSetCookie()
  if (cookies.length) res.setHeader('Set-Cookie', cookies)
}

const zip = promisify(gzip)
const level = 4

// Handing a short burst to workers can delay its earliest responses until
// the last request has run. For medium bodies, wait for sustained work.
export function compressionBudget(maxJobs = 24, maxBytes = 8 * 1024 * 1024,
  idleTime = () => performance.nodeTiming.idleTime) {
  let jobs = 0, bytes = 0, lastIdle = 0, consecutive = 0
  return raw => {
    const size = raw.length
    if (size < 32 * 1024 || jobs >= maxJobs || bytes + size > maxBytes) return
    const medium = size < 128 * 1024
    if (medium) {
      // Idle time excludes work spent running loaders and encoding pages.
      const idle = idleTime()
      if (idle - lastIdle >= 1) consecutive = 0
      lastIdle = idle
      if (consecutive < 32) { consecutive++; return }
    }
    if (jobs < (medium ? 2 : 1)) {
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
  const saved = entry && cache.compressed.get(entry)
  const accept = req.headers['accept-encoding']
  if (saved && acceptsGzip(accept)) return { ...saved, encoding: 'gzip', reused: true }
  const raw = Buffer.from(text)
  const decodedBytes = raw.length
  if (saved || decodedBytes < 1024 || !acceptsGzip(accept))
    return { body: raw, decodedBytes, encoding: 'identity' }
  // Finish a reusable encoding once before another observer can start it.
  const work = !entry && compress?.(raw)
  if (work) return work.then(body => ({ body, decodedBytes, encoding: 'gzip' }))
  const body = gzipSync(raw, { level })
  if (entry) cache.rememberGzip(entry, body, decodedBytes)
  return { body, decodedBytes, encoding: 'gzip' }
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
  res.end(req.method === 'HEAD' ? undefined : body)
  return { decodedBytes, encoding, bodyBytes:req.method==='HEAD' ? 0 : body.length }
}

export function send(req, res, status, text) {
  return sendBody(req, res, status, prepareBody(req, text))
}

export function json(req, res, status, value) {
  const text = typeof value === 'string' ? value : JSON.stringify(value)
  return sendBody(req, res, status, prepareBody(req, text), true)
}

export async function webResponse(req, res, response, record) {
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
    let item = await reader.read()
    while (!item.done && item.value?.byteLength===0) item = await reader.read()
    if (res.destroyed || res.writableEnded) return
    commit()
    while (!item.done) {
      if (!res.write(item.value)) {
        await new Promise(resolve=>{wake=resolve;res.once('drain',resolve)})
        res.off('drain',wake)
        wake = undefined
        if (res.destroyed || res.writableEnded) return
      }
      item = await reader.read()
      if (res.destroyed || res.writableEnded) return
    }
    res.end()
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
