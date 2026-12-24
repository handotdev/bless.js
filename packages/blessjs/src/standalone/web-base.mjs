// The native host passes owned copies of byte buffers. No typed array points into
// a connection, a renderer queue or the executable's memory-mapped payload.
export const native = globalThis.__blessNative

export function scalar(value) {
  const s = String(value)
  if (s.toWellFormed) return s.toWellFormed()
  return s.replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, pair => pair.length === 2 ? pair : '\ufffd')
}

export function view(value) {
  if (value instanceof ArrayBuffer) return new Uint8Array(value)
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
  throw new TypeError('Expected an ArrayBuffer or typed array.')
}

export class TextEncoder {
  get encoding() { return 'utf-8' }
  encode(value = '') { return native.encode(scalar(value)) }
  encodeInto(value, dest) {
    if (!(dest instanceof Uint8Array)) throw new TypeError('Expected Uint8Array destination.')
    const text = scalar(value)
    const encoded = native.encode(text)
    let written = Math.min(dest.length, encoded.length)
    while (written < encoded.length && (encoded[written] & 0xc0) === 0x80) written--
    dest.set(encoded.subarray(0, written))
    return { read: written === encoded.length ? text.length : native.decode(encoded.subarray(0, written)).length, written }
  }
}

export class TextDecoder {
  #carry = null
  #started = false
  constructor(label = 'utf-8', options = {}) {
    if (!/^(utf-?8|unicode-1-1-utf-8)$/i.test(String(label).trim())) throw new RangeError('Bless supports UTF-8 text only.')
    this.fatal = !!options.fatal
    this.ignoreBOM = !!options.ignoreBOM
  }
  get encoding() { return 'utf-8' }
  decode(value = new Uint8Array(), options = {}) {
    let data = view(value)
    if (this.#carry) {
      const joined = new Uint8Array(this.#carry.length + data.length)
      joined.set(this.#carry)
      joined.set(data, this.#carry.length)
      this.#carry = null
      data = joined
    }
    if (options.stream && data.length) {
      let i = data.length - 1
      while (i > 0 && (data[i] & 0xc0) === 0x80 && data.length - i < 4) i--
      const b = data[i]
      const width = b < 0xc2 || b > 0xf4 ? 1 : b < 0xe0 ? 2 : b < 0xf0 ? 3 : 4
      if (i + width > data.length) {
        this.#carry = data.slice(i)
        data = data.subarray(0, i)
      }
    }
    const text = native.decode(data)
    if (this.fatal) {
      const encoded = native.encode(text)
      if (encoded.length !== data.length || !encoded.every((b, i) => b === data[i])) {
        this.#started = false
        this.#carry = null
        throw new TypeError('Invalid UTF-8 sequence.')
      }
    }
    const strip = !this.#started && !this.ignoreBOM && text.charCodeAt(0) === 0xfeff
    this.#started = !!options.stream && (this.#started || text.length > 0)
    return strip ? text.slice(1) : text
  }
}

export class DOMException extends Error {
  constructor(message = '', name = 'Error') { super(message); this.name = String(name) }
}

export class AbortSignal {
  #listeners = new Set()
  #reason
  get aborted() { return this.#reason !== undefined }
  get reason() { return this.#reason }
  throwIfAborted() { if (this.aborted) throw this.#reason }
  addEventListener(type, fn) {
    if (type === 'abort' && fn && !this.aborted) this.#listeners.add(fn)
  }
  removeEventListener(type, fn) { if (type === 'abort') this.#listeners.delete(fn) }
  _abort(reason = new DOMException('The operation was aborted.', 'AbortError')) {
    if (this.aborted) return
    this.#reason = reason
    const event = { type: 'abort', target: this, currentTarget: this }
    if (this.onabort) this.#listeners.add(this.onabort)
    for (const fn of this.#listeners) {
      try {
        if (typeof fn === 'function') fn.call(this, event)
        else fn.handleEvent(event)
      } catch { native.log('An abort listener threw an exception.') }
    }
    this.#listeners.clear()
  }
  static abort(reason) {
    const signal = new AbortSignal()
    signal._abort(reason)
    return signal
  }
  static timeout(ms) {
    const signal = new AbortSignal()
    setTimeout(() => signal._abort(new DOMException('The operation timed out.', 'TimeoutError')), ms)
    return signal
  }
}

export class AbortController {
  signal = new AbortSignal()
  abort(reason) { this.signal._abort(reason) }
}

export function delay(ms = 0) {
  const n = Math.trunc(Number(ms))
  return n > 0 && n <= 2147483647 ? n : 1
}

export function timer(fn, ms, ...args) {
  if (typeof fn !== 'function') throw new TypeError('setTimeout requires a function.')
  return native.timer(delay(ms), args.length ? () => fn(...args) : fn)
}

export const hex = bytes => Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('')

export const crypto = {
  randomUUID() {
    const data = native.random(16)
    data[6] = (data[6] & 15) | 64
    data[8] = (data[8] & 63) | 128
    const h = hex(data)
    return [h.slice(0, 8), h.slice(8, 12), h.slice(12, 16), h.slice(16, 20), h.slice(20)].join('-')
  },
  getRandomValues(array) {
    if (!ArrayBuffer.isView(array) || array instanceof DataView || array instanceof Float32Array ||
        array instanceof Float64Array || (typeof Float16Array !== 'undefined' && array instanceof Float16Array))
      throw new TypeError('Expected an integer typed array.')
    if (array.byteLength > 65536) throw new DOMException('Expected at most 65536 random bytes.', 'QuotaExceededError')
    view(array).set(native.random(array.byteLength))
    return array
  }
}
