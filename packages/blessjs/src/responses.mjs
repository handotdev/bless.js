import { gzipSync } from 'node:zlib'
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

export function send(req, res, status, text, type = 'text/html; charset=utf-8') {
  if (res.destroyed || res.writableEnded) return
  const vary = new Set(['Accept','Accept-Encoding', ...String(res.getHeader('Vary') ?? '').split(/,\s*/).filter(Boolean)])
  res.setHeader('Vary', [...vary].join(', '))
  res.setHeader('Content-Type', type)
  if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store')
  let body = Buffer.from(text)
  const decodedBytes = body.length
  let encoding = 'identity'
  if (body.length >= 1024 && acceptsGzip(req.headers['accept-encoding'])) {
    body = gzipSync(body, { level: 4 })
    encoding = 'gzip'
    res.setHeader('Content-Encoding', 'gzip')
  }
  res.statusCode = status
  res.setHeader('Content-Length', body.length)
  res.end(req.method === 'HEAD' ? undefined : body)
  return { decodedBytes, encoding, bodyBytes:req.method==='HEAD' ? 0 : body.length }
}

export function json(req, res, status, value) {
  return send(req, res, status, typeof value === 'string' ? value : JSON.stringify(value), 'application/json; charset=utf-8')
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
