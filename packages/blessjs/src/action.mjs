import { encodeLoader } from './serialize.mjs'

// Both servers use the same contract, including native forms submitted before
// the browser runtime starts. An explicit public origin wins over Host at the
// request boundary. Never infer a trusted origin from a forwarding header.
function sameOrigin(headers, expected) {
  const site = headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return false
  const origin = headers.get('origin')
  if (origin !== null) return origin === expected
  const referer = headers.get('referer')
  if (!referer) return false
  try {
    const url = new URL(referer)
    return url.origin === expected && !url.username && !url.password
  } catch { return false }
}

const maxFields = 4096

async function fields(request, origin, bytes, multipart) {
  if (!sameOrigin(request.headers, origin)) throw new Response(null, { status:403 })
  const type = request.headers.get('content-type') ?? ''
  if (multipart && /^multipart\/form-data(?:\s*;|$)/i.test(type))
    return multipart(request, bytes, type, maxFields)
  if (!/^application\/x-www-form-urlencoded(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(type))
    throw new Response(null, { status:415 })
  // Decode the same bounded bytes used to create the Request. Keep Fetch's
  // exact handling of leading UTF-8 byte order marks, including repeated
  // marks, and use the original path on transports without a byte buffer.
  const body = bytes && bytes[0] !== 0xef ? new TextDecoder().decode(bytes) : await request.clone().text()
  // Each transport caps the body size. Bound the number of
  // allocations before decoding, especially on the embedded runtime.
  let count = 1
  for (let i = 0; i < body.length; i++)
    if (body[i] === '&' && ++count > maxFields) throw new Response(null, { status:413 })
  const params = new URLSearchParams(body.startsWith('?') ? '%3F' + body.slice(1) : body)
  if (!multipart) return params
  // Keep a single field type even if a second form posts only text.
  const form = new FormData()
  for (const [name,value] of params) form.append(name,value)
  return form
}

function destination(requestURL, location) {
  const url = location == null ? requestURL : new URL(location, requestURL.href)
  if (url.origin !== requestURL.origin || url.username || url.password ||
      !url.pathname.startsWith('/') || url.pathname.startsWith('//') || url.pathname.includes('\\'))
    throw new Error('An action redirect must stay on the same origin.')
  return url.pathname + url.search + url.hash
}

function loaderRequest(request) {
  const headers = new Headers(request.headers)
  for (const name of ['content-length','content-type','content-encoding','transfer-encoding']) headers.delete(name)
  return new Request(request.url, { headers, signal:request.signal })
}

// Native submissions use POST/303/GET. An enhanced same-page write with
// no response headers can run the fresh GET loader in this request. Keep
// real redirects for cookie changes, explicit destinations and any other
// response policy that must reach the browser before the next request.
export async function runAction(action, request, params, cache, enhanced = false, bytes, multipart, requestId) {
  const url = new URL(request.url)
  const formData = await fields(request, url.origin, bytes, multipart)
  request.signal.throwIfAborted()
  const headers = new Headers()
  let result
  const context = { params, request, headers, formData }
  if (requestId) context.requestId = requestId
  try { result = await action(context) }
  catch (error) {
    if (!(error instanceof Response)) throw error
    result = error
  }
  if (result !== undefined && !(result instanceof Response)) {
    const {json:feedback,data} = encodeLoader(result,true)
    if (!data || !Object.hasOwn(data,'error') || typeof data.error !== 'string' || !data.error)
      throw new TypeError('Return { error: "..." } for invalid fields or nothing on success.')
    request.signal.throwIfAborted()
    return { headers, feedback, actionData:data, request:loaderRequest(request) }
  }
  if (result instanceof Response) {
    if (result.status >= 400) throw result
    if (![301,302,303,307,308].includes(result.status) || !result.headers.has('location'))
      throw new TypeError('Use a redirect or an error Response from action().')
    for (const [key, value] of result.headers) {
      if (key === 'set-cookie') headers.append(key, value)
      else headers.set(key, value)
    }
  }
  // An application can commit a write even after its client disconnects.
  // Advance the epoch before checking the signal to retire in-flight reads.
  cache?.clear()
  request.signal.throwIfAborted()
  if (enhanced && headers.keys().next().done)
    return { headers, request:loaderRequest(request) }
  headers.set('location', destination(url, headers.get('location')))
  headers.set('cache-control', 'private, no-store')
  return { headers }
}
