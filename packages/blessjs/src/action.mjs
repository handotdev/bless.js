import { serialize } from './serialize.mjs'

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

async function fields(request, origin) {
  if (!sameOrigin(request.headers, origin)) throw new Response(null, { status:403 })
  const type = request.headers.get('content-type') ?? ''
  if (!/^application\/x-www-form-urlencoded(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i.test(type))
    throw new Response(null, { status:415 })
  const body = await request.clone().text()
  // Each transport also caps the body at 1 MiB. Bound the number of
  // allocations before decoding, especially on the embedded runtime.
  let count = 1
  for (let i = 0; i < body.length; i++)
    if (body[i] === '&' && ++count > 4096) throw new Response(null, { status:413 })
  return new URLSearchParams(body.startsWith('?') ? '%3F' + body.slice(1) : body)
}

function destination(requestURL, location) {
  const url = location == null ? requestURL : new URL(location, requestURL.href)
  if (url.origin !== requestURL.origin || url.username || url.password ||
      !url.pathname.startsWith('/') || url.pathname.startsWith('//') || url.pathname.includes('\\'))
    throw new Error('An action redirect must stay on the same origin.')
  return url.pathname + url.search + url.hash
}

// Success is a POST/303/GET round trip. Fetch follows the redirect too, so
// the next loader sees the new cookies and the browser never retries a POST.
// A validation result belongs to this response only and bypasses shared reads.
export async function runAction(action, request, params, cache) {
  const url = new URL(request.url)
  const formData = await fields(request, url.origin)
  request.signal.throwIfAborted()
  const headers = new Headers()
  let result
  try { result = await action({ params, request, headers, formData }) }
  catch (error) {
    if (!(error instanceof Response)) throw error
    result = error
  }
  if (result !== undefined && !(result instanceof Response)) {
    const feedback = serialize(result)
    if (!result || typeof result.error !== 'string' || !result.error)
      throw new TypeError('Return { error: "..." } for invalid fields or nothing on success.')
    request.signal.throwIfAborted()
    const incoming = new Headers(request.headers)
    for (const name of ['content-length','content-type','transfer-encoding']) incoming.delete(name)
    return { headers, feedback, request:new Request(request.url, { headers:incoming, signal:request.signal }) }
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
  cache.clear()
  request.signal.throwIfAborted()
  headers.set('location', destination(url, headers.get('location')))
  headers.set('cache-control', 'private, no-store')
  return { headers }
}
