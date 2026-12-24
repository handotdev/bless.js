import util from 'util/'
import { TextEncoder, TextDecoder } from '../web-base.mjs'

export { TextEncoder, TextDecoder }
export const { callbackify, deprecate, format, inherits, inspect, isBuffer, isDate, isError,
  isObject, isRegExp, promisify, types } = util
export default { ...util, TextEncoder, TextDecoder }
