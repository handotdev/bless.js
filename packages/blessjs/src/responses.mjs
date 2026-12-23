import { gzipSync } from 'node:zlib'
import { acceptsGzip } from './assets.mjs'
import { escapeHTML, escapeJSON } from './serialize.mjs'

const ignored = new Set(['connection', 'content-length', 'transfer-encoding', 'keep-alive', 'te', 'trailer', 'upgrade'])
export const navigation = req => req.headers.accept === 'application/vnd.bless+json'

export function outgoing(res, headers) {
  if (!headers) return
  for (const [key, value] of headers) {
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
    outgoing(res, response.headers)
    if (!res.hasHeader('Cache-Control')) res.setHeader('Cache-Control', 'no-store')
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

const messages = {
  400: ['Invalid URL', 'Check the address and try again.'],
  404: ['Page not found', 'This address does not match an available page.'],
  405: ['Method not allowed', 'Use one of the methods listed in the Allow header.'],
  413: ['Request too large', 'Send a request smaller than one MiB.'],
  500: ['Something went wrong', 'This page could not be loaded. Try again or go home.'],
  503: ['Temporarily busy', 'Try again in a moment.'],
  504: ['Request timed out', 'The server took too long to respond.']
}

export function problem(req, res, status, hint, devId) {
  if (res.destroyed || res.writableEnded) return
  if (res.headersSent) return res.destroy()
  const [title, message] = messages[status] ?? ['Request failed', 'Check the request and try again.']
  const detail = hint || message
  if (navigation(req)) return json(req, res, status, { error: { status, title, detail } })
  const watch = devId ? `<script type="module">fetch('/_bless/dev?since=${devId}').then(r=>r.json()).then(function check(x){if(x.closed)return;if(x.id!=='${devId}')location.reload();else fetch('/_bless/dev?since=${devId}').then(r=>r.json()).then(check)}).catch(()=>{})</script>` : ''
  send(req, res, status, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${status} · ${title}</title><style>body{color:#201f20;background:#fbf8f2;font:17px/1.5 system-ui;margin:12vh auto;padding:24px;max-width:620px}h1{font:500 clamp(34px,6vw,60px)/1.05 Georgia,serif;letter-spacing:-.04em;margin:.5em 0}p{white-space:pre-wrap;overflow-wrap:anywhere}a,b{color:#ab2326}a{margin-right:20px}</style></head><body><main><b>✦　${status}</b><h1>${title}</h1><p>${escapeHTML(detail)}</p><a href="/">Go home</a><a href="">Try again</a></main>${watch}</body></html>`)
}

export function methodError(req, res, methods) {
  res.setHeader('Allow', methods.join(', '))
  return problem(req, res, 405)
}

export function htmlDocument(markup, state, manifest, route) {
  let head = ''
  // React 19 places hoistable metadata at the start of the SSR fragment.
  markup = markup.replace(/^(?:(?:<title>[^<]*<\/title>|<meta [^>]*\/?>|<link [^>]*\/?>))+/i, tags => {
    head = tags
    return ''
  })
  const css = route.browser.css.map(path => `<link rel="stylesheet" data-bless-css href="${path}">`).join('')
  const preload = route.js.filter(path => path !== manifest.boot).map(path => `<link rel="modulepreload" href="${path}">`).join('')
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}${css}${preload}<script src="${manifest.boot}" type="module"></script></head><body><div id="bless">${markup}</div><script id="__bless" type="application/json">${escapeJSON(state)}</script></body></html>`
}
