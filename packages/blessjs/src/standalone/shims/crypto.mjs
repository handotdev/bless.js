import { native, crypto } from '../web-base.mjs'
import { Buffer } from './buffer.mjs'

export const randomUUID = crypto.randomUUID
export const webcrypto = crypto
export const getRandomValues = crypto.getRandomValues

export function randomBytes(size) {
  if (arguments.length > 1) throw new TypeError('Use synchronous randomBytes(size) in standalone apps.')
  if (!Number.isSafeInteger(size) || size < 0 || size > 65536) throw new RangeError('Expected 0–65536 random bytes.')
  return Buffer.from(native.random(size))
}
