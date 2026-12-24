import { AbortSignal, native, scalar, TextDecoder, view } from './web-base.mjs'
import { ReadableStream } from './web-streams.mjs'
import { URL, URLSearchParams } from './web-url.mjs'

function nameOf(input) {
  const name = String(input)
  if (!/^[a-zA-Z0-9!#$%&'*+\-.^_`|~]+$/.test(name)) throw new TypeError('Invalid HTTP header name.')
  return name.toLowerCase()
}
function valueOf(input) {
  const value = String(input)
  if (/[^\t\x20-\x7e\x80-\xff]/.test(value)) throw new TypeError('Invalid HTTP header value.')
  let start = 0, end = value.length
  while (start < end && (value[start] === ' ' || value[start] === '\t')) start++
  while (end > start && (value[end-1] === ' ' || value[end-1] === '\t')) end--
  return value.slice(start,end)
}
// The renderer owns these new input headers. Public Request/Response
// constructors still take defensive copies from application code.
export const transportHeaders = Symbol('transportHeaders')
export class Headers {
  static empty(headers) { return headers.#values.size === 0 }
  #values = new Map()
  constructor(input = []) {
    if (input instanceof Headers) {
      for (const [name,values] of input.#values) this.#values.set(name, [...values])
      return
    }
    if (input == null) throw new TypeError('Expected headers.')
    for (const pair of input[Symbol.iterator] ? input : Object.entries(input)) {
      if (pair.length !== 2 || typeof pair === 'string') throw new TypeError('Expected [name, value] header pairs.')
      this.append(pair[0], pair[1])
    }
  }
  get(name) { return this.#values.get(nameOf(name))?.join(', ') ?? null }
  getSetCookie() { return [...(this.#values.get('set-cookie') ?? [])] }
  has(name) { return this.#values.has(nameOf(name)) }
  append(name, value) {
    name = nameOf(name)
    const current = this.#values.get(name)
    if (current) current.push(valueOf(value))
    else this.#values.set(name, [valueOf(value)])
  }
  set(name, value) { this.#values.set(nameOf(name), [valueOf(value)]) }
  delete(name) { this.#values.delete(nameOf(name)) }
  *entries() {
    for (const name of [...this.#values.keys()].sort()) {
      const values = this.#values.get(name)
      if (!values) continue
      if (name === 'set-cookie') {
        for (const value of values) yield [name,value]
      } else yield [name,values.join(', ')]
    }
  }
  *keys() { for (const [name] of this) yield name }
  *values() { for (const [,value] of this) yield value }
  [Symbol.iterator]() { return this.entries() }
  forEach(fn, receiver) { for (const [name,value] of this) fn.call(receiver, value, name, this) }
}

const raw = Symbol('body')
const consume = Symbol('consume')
function bytes(data) {
  if (data == null) return new Uint8Array()
  return typeof data === 'string' ? native.encode(data) : data
}
function requireFree(body) {
  if (body.bodyUsed || body[raw]?.locked) throw new TypeError('Body already used.')
}
export function responsePayload(body) {
  return body[consume]()
}

class Body {
  #used = false
  constructor(headers, data, own = false) {
    this.headers = own ? headers : new Headers(headers)
    if (data == null) this[raw] = null
    else if (data instanceof ReadableStream) {
      if (data.locked || data.disturbed) throw new TypeError('Stream already used.')
      this[raw] = data
    } else if (ArrayBuffer.isView(data) || data instanceof ArrayBuffer) {
      this[raw] = view(data).slice()
    } else {
      this[raw] = scalar(data)
      if (!this.headers.has('content-type')) this.headers.set('content-type', data instanceof URLSearchParams ?
        'application/x-www-form-urlencoded;charset=UTF-8' : 'text/plain;charset=UTF-8')
    }
  }
  get bodyUsed() { return this.#used || !!this[raw]?.disturbed }
  [consume]() {
    requireFree(this)
    this.#used = this[raw] != null
    return this[raw]
  }
  get body() {
    const data = this[raw]
    if (data == null || data instanceof ReadableStream) return data
    this[raw] = new ReadableStream({ start(controller) {
      controller.enqueue(bytes(data))
      controller.close()
    } })
    if (this.#used) this[raw].getReader().read()
    return this[raw]
  }
  async bytes() {
    const data = this[consume]()
    if (data == null) return new Uint8Array()
    if (!(data instanceof ReadableStream)) return bytes(data)
    const chunks = []
    let length = 0
    for await (const chunk of data) {
      if (!(chunk instanceof Uint8Array)) throw new TypeError('Expected stream of bytes.')
      length += chunk.length
      chunks.push(chunk)
    }
    const buffer = new Uint8Array(length)
    let offset = 0
    for (const chunk of chunks) { buffer.set(chunk, offset); offset += chunk.length }
    return buffer
  }
  async arrayBuffer() { return (await this.bytes()).buffer }
  async text() { return new TextDecoder().decode(await this.bytes()) }
  async json() { return JSON.parse(await this.text()) }
  _copy() {
    requireFree(this)
    const data = this[raw]
    if (data instanceof ReadableStream) throw new TypeError('Cloning a stream is unsupported in standalone.')
    return data
  }
}

const method = value => {
  const token = String(value)
  if (!/^[A-Za-z]+$/.test(token) || /^(CONNECT|TRACE|TRACK)$/i.test(token)) throw new TypeError('Invalid HTTP method.')
  return token.toUpperCase()
}

export class Request extends Body {
  constructor(input, init = {}) {
    const prior = input instanceof Request ? input : null
    const body = init.body ?? prior?._copy()
    super(init.headers ?? prior?.headers, body, init[transportHeaders])
    this.method = method(init.method ?? prior?.method ?? 'GET')
    if ((this.method === 'GET' || this.method === 'HEAD') && body != null) throw new TypeError('Invalid request body.')
    this.url = prior?.url ?? new URL(input).href
    this.signal = init.signal ?? prior?.signal ?? new AbortSignal()
    if (!(this.signal instanceof AbortSignal)) throw new TypeError('Expected an AbortSignal.')
  }
  clone() { return new Request(this) }
}

export class Response extends Body {
  constructor(body = null, init = {}) {
    super(init.headers, body)
    const status = init.status ?? 200
    if (!Number.isInteger(status) || status < 200 || status > 599) throw new RangeError('Invalid response status.')
    if ([204,205,304].includes(status) && body != null) throw new TypeError('Invalid response body.')
    this.status = status
    this.statusText = valueOf(init.statusText ?? '')
    this.url = ''
    this.redirected = false
  }
  get ok() { return this.status >= 200 && this.status < 300 }
  clone() {
    const copy = new Response(this._copy(), this)
    copy.url = this.url
    copy.redirected = this.redirected
    return copy
  }
  static json(value, init = {}) {
    const text = JSON.stringify(value)
    if (text === undefined) throw new TypeError('A JSON response needs a serializable value.')
    const headers = new Headers(init.headers)
    if (!headers.has('content-type')) headers.set('content-type', 'application/json')
    return new Response(text, {...init,headers})
  }
  static redirect(url, status = 302) {
    if (![301,302,303,307,308].includes(status)) throw new RangeError('Invalid redirect status.')
    return new Response(null, {status, headers:{location:new URL(url).href}})
  }
}

export async function fetch(input, init = {}) {
  const request = new Request(input, init)
  const { signal, url, method, headers } = request
  signal.throwIfAborted()
  const target = new URL(url)
  if (target.protocol !== 'https:' && !['127.0.0.1','localhost'].includes(target.hostname))
    throw new TypeError('Standalone fetch requires HTTPS or HTTP on 127.0.0.1 or localhost.')
  target.hash = ''
  if (request[raw] instanceof ReadableStream)
    throw new TypeError('Standalone fetch requires a buffered request body.')
  if (init.redirect != null && !['manual','error'].includes(init.redirect))
    throw new TypeError('Standalone fetch does not follow redirects. Use redirect "manual" or "error".')
  if (init.integrity || init.credentials === 'include' || init.keepalive)
    throw new TypeError('Unsupported standalone fetch options.')
  const body = request[raw] == null ? null : await request.bytes()
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    let token
    function cancel() {
      native.cancelFetch(token)
      reject(signal.reason)
    }
    function finish(error, status, pairs, data) {
      signal.removeEventListener('abort', cancel)
      if (signal.aborted) return
      if (error) return reject(new TypeError('Standalone fetch failed.'))
      if (init.redirect === 'error' && [301,302,303,307,308].includes(status))
        return reject(new TypeError('Unexpected HTTP redirect.'))
      try {
        const empty = method === 'HEAD' || [204,205,304].includes(status)
        const response = new Response(empty ? null : data, {status,headers:pairs})
        response.url = target.href
        resolve(response)
      } catch (cause) { reject(cause) }
    }
    token = native.fetch(target.href, method, [...headers], body, finish)
    signal.addEventListener('abort', cancel, {once:true})
  })
}
