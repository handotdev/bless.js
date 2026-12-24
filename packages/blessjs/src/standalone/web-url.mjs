// HTTP(S) URLs for loaders, API requests and loopback fetch. Other schemes,
// credentials, non-ASCII hosts and abbreviated numeric IP addresses are unsupported.
import { native, scalar } from './web-base.mjs'

function decodeForm(input) {
  const value = input.replace(/\+/g, ' ')
  if (!value.includes('%')) return value
  try { return decodeURIComponent(value) } catch {
    // A malformed escape stays literal. Invalid UTF-8 bytes become U+FFFD.
    const source = native.encode(value)
    let n = 0
    for (let i = 0; i < source.length; i++) {
      if (source[i] === 37 && i + 2 < source.length) {
        const pair = String.fromCharCode(source[i + 1], source[i + 2])
        if (/^[\da-f]{2}$/i.test(pair)) {
          source[n++] = parseInt(pair, 16)
          i += 2
          continue
        }
      }
      source[n++] = source[i]
    }
    return native.decode(source.subarray(0, n))
  }
}
const percent = c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()
const encodeForm = value => encodeURIComponent(value).replace(/[!'()~]/g, percent).replace(/%20/g, '+')

export class URLSearchParams {
  #pairs = []
  #update
  constructor(init = '', update) {
    this.#update = update
    if (init == null) return
    if (typeof init !== 'object') this._parse(scalar(init).replace(/^\?/, ''))
    else if (init[Symbol.iterator]) {
      for (const input of init) {
        const pair = Array.from(input)
        if (pair.length !== 2) throw new TypeError('Expected [key, value] pairs.')
        this.#pairs.push([scalar(pair[0]), scalar(pair[1])])
      }
    } else {
      for (const [k, v] of Object.entries(init)) this.#pairs.push([scalar(k), scalar(v)])
    }
  }
  _parse(query) {
    this.#pairs.length = 0
    for (const field of query.split('&')) {
      if (!field) continue
      const at = field.indexOf('=')
      this.#pairs.push([decodeForm(at < 0 ? field : field.slice(0, at)), at < 0 ? '' : decodeForm(field.slice(at + 1))])
    }
  }
  get size() { return this.#pairs.length }
  append(key, value) {
    this.#pairs.push([scalar(key), scalar(value)])
    this.#update?.(this.toString())
  }
  set(key, value) {
    key = scalar(key)
    value = scalar(value)
    let seen = false
    this.#pairs = this.#pairs.filter(pair => {
      if (pair[0] !== key) return true
      if (seen) return false
      seen = true
      pair[1] = value
      return true
    })
    if (!seen) this.#pairs.push([key, value])
    this.#update?.(this.toString())
  }
  delete(key, value) {
    key = scalar(key)
    if (value !== undefined) value = scalar(value)
    this.#pairs = this.#pairs.filter(([k,v]) => k !== key || (value !== undefined && value !== v))
    this.#update?.(this.toString())
  }
  get(key) {
    key = scalar(key)
    return this.#pairs.find(([k]) => key === k)?.[1] ?? null
  }
  getAll(key) {
    key = scalar(key)
    return this.#pairs.filter(([k]) => key === k).map(pair => pair[1])
  }
  has(key, value) { return value === undefined ? this.get(key) !== null : this.getAll(key).includes(scalar(value)) }
  sort() {
    this.#pairs.sort(([a], [b]) => a === b ? 0 : a < b ? -1 : 1)
    this.#update?.(this.toString())
  }
  *entries() { for (let i = 0; i < this.size; i++) yield [...this.#pairs[i]] }
  *keys() { for (const [key] of this) yield key }
  *values() { for (const [,value] of this) yield value }
  [Symbol.iterator]() { return this.entries() }
  forEach(fn, receiver) { for (const [k, v] of this) fn.call(receiver, v, k, this) }
  toString() { return this.#pairs.map(([k,v]) => encodeForm(k) + '=' + encodeForm(v)).join('&') }
}

function invalid() { throw new TypeError('Expected an HTTP(S) URL with a valid ASCII host.') }
function normalizeIPv6(literal) {
  const parts = literal.slice(1, -1).split('::')
  const groups = s => s ? s.split(':') : []
  const a = groups(parts[0])
  const b = groups(parts[1])
  const omitted = 8 - a.length - b.length
  if (parts.length > 2 || (parts.length === 1 ? omitted !== 0 : omitted < 1)) invalid()
  const hex = [...a, ...Array(omitted).fill('0'), ...b].map(part => {
    if (!/^[a-f0-9]{1,4}$/i.test(part)) invalid()
    return parseInt(part,16).toString(16)
  })
  let longest = 1, start = -1, l = 0
  for (let i = 0; i < hex.length; i++) {
    l = hex[i] === '0' ? l + 1 : 0
    if (l > longest) { start = i - l + 1; longest = l }
  }
  const address = start < 0 ? hex.join(':') :
    hex.slice(0, start).join(':') + '::' + hex.slice(start + longest).join(':')
  return '[' + address + ']'
}

function authority(protocol, input) {
  const match = /^(\[[0-9a-f:]+\]|[a-z0-9._-]+)(?::(\d*))?$/i.exec(input)
  if (!match) invalid()
  let host = match[1].toLowerCase()
  if (host.startsWith('[')) host = normalizeIPv6(host)
  else if (/(?:^|\.)(?:\d+|0x[0-9a-f]*)\.?$/.test(host)) {
    host = host.replace(/\.$/, '')
    const octets = host.split('.')
    if (octets.length !== 4 || octets.some(x => !/^(0|[1-9]\d{0,2})$/.test(x) || +x > 255)) invalid()
  }
  const port = match[2] ? +match[2] : undefined
  if (port > 65535) invalid()
  return [host, port === undefined || port === (protocol === 'https:' ? 443 : 80) ? '' : String(port)]
}

function escape(value, pattern) {
  return value.replace(pattern, c => c.charCodeAt(0) < 128 ? percent(c) : encodeURIComponent(c))
}
const pathEscape = /[\u0000- "#<>?`{}\u007f-\u{10ffff}]/gu
const queryEscape = /[\u0000- "#'<>\u007f-\u{10ffff}]/gu
const hashEscape = /[\u0000- "<>`\u007f-\u{10ffff}]/gu

function normalizePath(path) {
  if (!path) return '/'
  const value = escape(path.replace(/\\/g, '/'), pathEscape)
  if (!value.includes('.') && !/%2e/i.test(value)) return value.startsWith('/') ? value : '/' + value
  const segments = value.replace(/^\//, '').split('/')
  const result = []
  for (let i=0; i<segments.length; i++) {
    const item = segments[i]
    const dot = item.replace(/%2e/ig, '.')
    if (dot === '.' || dot === '..') {
      if (dot === '..') result.pop()
      if (i === segments.length - 1) result.push('')
    } else result.push(item)
  }
  return '/' + result.join('/')
}

export class URL {
  #protocol
  #hostname
  #port
  #pathname
  #query
  #fragment
  #params
  constructor(input, base) {
    const text = scalar(input)
    let start = 0, end = text.length
    while (start < end && text.charCodeAt(start) <= 32) start++
    while (end > start && text.charCodeAt(end - 1) <= 32) end--
    const value = text.slice(start, end).replace(/[\r\n\t]/g, '')
    const baseURL = base === undefined ? null : base instanceof URL ? base : new URL(base)
    const match = /^(?:([a-z][a-z0-9+.-]*:))?(?:\/\/([^/?#]*))?([^?#]*)(\?[^#]*)?(#.*)?$/is.exec(value)
    if (!match) invalid()
    const [,scheme,host,path,search,hash] = match
    this.#protocol = scheme?.toLowerCase() ?? baseURL?.protocol
    if (!['http:','https:'].includes(this.#protocol) || (scheme && host === undefined)) invalid()
    if (host !== undefined) {
      ;[this.#hostname, this.#port] = authority(this.#protocol, host)
      this.#pathname = normalizePath(path)
    } else {
      if (!baseURL) invalid()
      this.#hostname = baseURL.hostname
      this.#port = baseURL.port
      const directory = baseURL.pathname.slice(0, baseURL.pathname.lastIndexOf('/') + 1)
      this.#pathname = path ? normalizePath(path.startsWith('/') ? path : directory + path) : baseURL.pathname
    }
    if (host === undefined && !path && search === undefined) this.#query = baseURL.#query
    else this.search = search ?? ''
    this.hash = hash ?? ''
  }
  get protocol() { return this.#protocol }
  get hostname() { return this.#hostname }
  get port() { return this.#port }
  get host() { return this.hostname + (this.port ? ':' + this.port : '') }
  get origin() { return this.protocol + '//' + this.host }
  get href() { return this.origin + this.pathname + this.#query + this.#fragment }
  get pathname() { return this.#pathname }
  set pathname(path) { this.#pathname = normalizePath(scalar(path)) }
  get hash() { return this.#fragment === '#' ? '' : this.#fragment }
  set hash(value) {
    value = scalar(value)
    this.#fragment = value ? '#' + escape(value.replace(/^#/, ''), hashEscape) : ''
  }
  get search() { return this.#query === '?' ? '' : this.#query }
  set search(value) {
    value = scalar(value)
    this.#query = value ? '?' + escape(value.replace(/^\?/, ''), queryEscape) : ''
    this.#params?._parse(this.#query.slice(1))
  }
  get searchParams() {
    if (!this.#params) {
      this.#params = new URLSearchParams(this.#query, text => { this.#query = text ? '?' + text : '' })
    }
    return this.#params
  }
  static canParse(input, base) { try { new URL(input, base); return true } catch { return false } }
  static parse(input, base) { try { return new URL(input, base) } catch { return null } }
  toString() { return this.href }
  toJSON() { return this.href }
}
