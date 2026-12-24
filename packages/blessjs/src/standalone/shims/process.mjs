import { native } from '../web-base.mjs'

export const { pid, platform, arch } = native
export const env = new Proxy(Object.create(null), {
  get(_, key) {
    if (key === 'NODE_ENV') return 'production'
    if (typeof key === 'string' && key && !/[\0=]/.test(key)) return native.env(key)
  },
  set() { throw new TypeError('Standalone environment variables are read-only.') },
  defineProperty() { throw new TypeError('Standalone environment variables are read-only.') },
  deleteProperty() { throw new TypeError('Standalone environment variables are read-only.') }
})

export function cwd() {
  if (typeof native.cwd !== 'function') throw new Error('This host does not expose a working directory.')
  return native.cwd()
}
export function nextTick(fn, ...args) {
  if (typeof fn !== 'function') throw new TypeError('Expected a callback.')
  queueMicrotask(() => fn(...args))
}
const ns = () => BigInt(Math.trunc(native.now() * 1e6))
export function hrtime(previous) {
  let value = ns()
  if (previous !== undefined) {
    if (!Array.isArray(previous) || previous.length !== 2) throw new TypeError('Expected a seconds and nanoseconds tuple.')
    value -= BigInt(previous[0]) * 1000000000n + BigInt(previous[1])
  }
  const seconds = Math.floor(Number(value) / 1e9)
  return [seconds, Number(value - BigInt(seconds) * 1000000000n)]
}
hrtime.bigint = ns

export function emitWarning(message) { console.warn(String(message)) }
export const noDeprecation = false, throwDeprecation = false, traceDeprecation = false
export default { env, pid, platform, arch, cwd, nextTick, hrtime, emitWarning,
  noDeprecation, throwDeprecation, traceDeprecation }
