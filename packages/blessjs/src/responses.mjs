import { gzipSync } from 'node:zlib'
import { acceptsGzip } from './assets.mjs'
import { hasCredentials, isSharedCacheHeader } from './cache.mjs'
import { escapeJSON } from './serialize.mjs'
import { problemDetails, problemDocument } from './document.mjs'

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

export function send(req, res, status, text, type = 'text/html; charset=utf-8', cache, entry) {
  if (res.destroyed || res.writableEnded) return
  const vary = res.getHeader('Vary')
  res.setHeader('Vary', vary ? [...new Set(['Accept','Accept-Encoding', ...String(vary).split(/,\s*/).filter(Boolean)])].join(', ') :
    'Accept, Accept-Encoding')
  res.setHeader('Content-Type', type)
  if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store')
  const saved = entry && cache.compressed.get(entry)
  const raw = saved ? undefined : Buffer.from(text)
  const decodedBytes = saved ? saved.decodedBytes : raw.length
  const gzip = decodedBytes >= 1024 && acceptsGzip(req.headers['accept-encoding'])
  let body
  if (gzip) {
    body = saved ? saved.body : gzipSync(raw, { level: 4 })
    if (entry && !saved) cache.rememberGzip(entry, body, decodedBytes)
    res.setHeader('Content-Encoding', 'gzip')
  } else body = raw ?? Buffer.from(text)
  res.statusCode = status
  res.setHeader('Content-Length', body.length)
  res.end(req.method === 'HEAD' ? undefined : body)
  return { decodedBytes, encoding: gzip ? 'gzip' : 'identity', bodyBytes:req.method==='HEAD' ? 0 : body.length }
}

export function json(req, res, status, value, cache, entry) {
  return send(req, res, status, typeof value === 'string' ? value : JSON.stringify(value), 'application/json; charset=utf-8', cache, entry)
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

export function problem(req, res, status, hint, devId) {
  if (res.destroyed || res.writableEnded) return
  if (res.headersSent) return res.destroy()
  const error = problemDetails(status, hint)
  if (navigation(req)) return json(req, res, status, { error })
  const watch = devId ? `<script type="module">const id=${escapeJSON(JSON.stringify(devId))},url='/_bless/dev?since='+encodeURIComponent(id);fetch(url).then(r=>r.json()).then(function check(x){if(x.closed)return;if(x.id!==id)location.reload();else fetch(url).then(r=>r.json()).then(check)}).catch(()=>{})</script>` : ''
  send(req, res, status, problemDocument(error, watch))
}

export function methodError(req, res, methods) {
  res.setHeader('Allow', methods.join(', '))
  return problem(req, res, 405)
}

export { htmlDocument } from './document.mjs'
