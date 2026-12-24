// Keep the browser implementation private to the embedded JS realm.
// The trailing slash selects the pinned npm package instead of the builtin.
import implementation from 'buffer/'
import { DOMException } from '../web-base.mjs'

export const { Buffer, SlowBuffer, INSPECT_MAX_BYTES, kMaxLength } = implementation
const { from, byteLength, isEncoding } = Buffer
const { toString, write } = Buffer.prototype
const urlSafe = encoding => typeof encoding === 'string' && encoding.toLowerCase() === 'base64url'
const standard = encoding => urlSafe(encoding) ? 'base64' : encoding

Buffer.isEncoding = encoding => urlSafe(encoding) || isEncoding(encoding)
Buffer.from = (value, encoding, length) => from(value, standard(encoding), length)
Buffer.byteLength = (value, encoding) => byteLength(value, standard(encoding))
Buffer.prototype.toString = function (encoding, start, end) {
  const value = toString.call(this, standard(encoding), start, end)
  return urlSafe(encoding) ? value.replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '') : value
}
Buffer.prototype.toLocaleString = Buffer.prototype.toString
Buffer.prototype.write = function (value, offset, length, encoding) {
  return write.call(this, value, standard(offset), standard(length), standard(encoding))
}

export function atob(input) {
  if (!arguments.length) throw new TypeError('Expected a base64 string.')
  const text = String(input).replace(/[\t\n\f\r ]/g, '')
  const raw = text.length % 4 ? text : text.replace(/={1,2}$/, '')
  if (raw.length % 4 === 1 || /[^a-z0-9+/]/i.test(raw))
    throw new DOMException('Invalid base64 input.', 'InvalidCharacterError')
  return Buffer.from(raw, 'base64').toString('latin1')
}

export function btoa(input) {
  if (!arguments.length) throw new TypeError('Expected a binary string.')
  const text = String(input)
  if (/[^\0-\xff]/.test(text)) throw new DOMException('Expected Latin-1 input.', 'InvalidCharacterError')
  return Buffer.from(text, 'latin1').toString('base64')
}
export default { Buffer, SlowBuffer, INSPECT_MAX_BYTES, kMaxLength, atob, btoa }
