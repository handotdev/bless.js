// Validate before JSON.stringify so unsupported values cannot silently disappear,
// turn into null, call toJSON, or change type between server and browser.
export function serialize(value) {
  // Serialize the validated data descriptors. A second read of the original
  // object could invoke application hooks or produce a different value.
  const copies = new Map()
  const stack = new Set()
  function visit(current, at, depth) {
    const invalid = reason => {
      throw new TypeError(`load() returned ${reason} at ${at}. Return JSON data only.`)
    }
    if (depth > 96) invalid('deeply nested data')
    if (current === null || typeof current === 'string' || typeof current === 'boolean') return
    if (typeof current === 'number') {
      if (!Number.isFinite(current) || Object.is(current, -0)) invalid('a non-JSON number')
      return
    }
    if (typeof current !== 'object') invalid(typeof current)
    if (stack.has(current)) invalid('a cycle')
    stack.add(current)
    const proto = Object.getPrototypeOf(current)
    const array = Array.isArray(current)
    if (array ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) invalid('a class instance')
    if (Object.getOwnPropertySymbols(current).length) invalid('a symbol key')
    const keys = Object.getOwnPropertyNames(current)
    if (array && keys.length !== current.length + 1) invalid('a sparse or extended array')
    // Keep inherited properties and JSON hooks off the hydration snapshot.
    const copy = array ? Object.setPrototypeOf([], null) : Object.create(null)
    for (const key of keys) {
      if (array && key === 'length') continue
      if (array && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= current.length)) invalid('an extended array')
      const descriptor = Object.getOwnPropertyDescriptor(current, key)
      if (!descriptor.enumerable || !('value' in descriptor)) invalid('a non-enumerable or computed property')
      visit(descriptor.value, array ? `${at}[${key}]` : `${at}.${key}`, depth + 1)
      copy[key] = copies.get(descriptor.value) ?? descriptor.value
    }
    copies.set(current, copy)
    stack.delete(current)
  }
  visit(value, 'data', 0)
  return JSON.stringify(copies.get(value) ?? value)
}

const escapes = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029' }
export const escapeJSON = json => json.replace(/[<>&\u2028\u2029]/g, ch => escapes[ch])
export const escapeHTML = value => String(value).replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
