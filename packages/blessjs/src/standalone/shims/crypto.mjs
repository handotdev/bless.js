import { native, crypto, hex } from '../web-base.mjs'

export const randomUUID = crypto.randomUUID

class RandomBytes extends Uint8Array {
  toString(encoding = 'utf8') {
    if (encoding === 'hex') return hex(this)
    if (/^utf-?8$/i.test(encoding)) return native.decode(this)
    throw new TypeError('Only hex and UTF-8 are supported by standalone randomBytes.')
  }
}

export function randomBytes(size) {
  if (arguments.length > 1) throw new TypeError('Use synchronous randomBytes(size) in standalone apps.')
  if (!Number.isSafeInteger(size) || size < 0 || size > 65536) throw new RangeError('Expected 0–65536 random bytes.')
  return new RandomBytes(native.random(size))
}
