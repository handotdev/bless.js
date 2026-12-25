// Walk own data descriptors once. Never ask JSON.stringify to inspect an
// application object, its getters, inherited properties or a toJSON hook.
// Keep one detached, writable JSON tree for the request's own render and
// capture the bytes before app components can mutate it. Clone repeated
// siblings independently, matching JSON.parse and the browser.
export function dataSnapshot(value) {
  const parents = [], path = []
  function invalid(reason, depth) {
    let at = 'data'
    for (let i = 0; i < depth; i++)
      at += Array.isArray(parents[i]) ? '[' + path[i] + ']' : '.' + path[i]
    throw new TypeError(`load() returned ${reason} at ${at}. Return JSON data only.`)
  }
  function visit(current, depth) {
    if (depth > 96) invalid('deeply nested data',depth)
    if (current === null || typeof current === 'string' || typeof current === 'boolean') return current
    if (typeof current === 'number') {
      if (!Number.isFinite(current) || Object.is(current,-0)) invalid('a non-JSON number',depth)
      return current
    }
    if (typeof current !== 'object') invalid(typeof current,depth)
    if (parents.includes(current)) invalid('a cycle',depth)
    const array = Array.isArray(current)
    const proto = Object.getPrototypeOf(current)
    if (array ? proto !== Array.prototype : proto !== Object.prototype && proto !== null)
      invalid('a class instance',depth)
    const keys = Reflect.ownKeys(current)
    const length = array && Object.getOwnPropertyDescriptor(current,'length')?.value
    if (array && (!Number.isInteger(length) || keys.length !== length + 1)) invalid('a sparse or extended array',depth)
    const copy = array ? [] : {}
    let index = 0
    parents.push(current)
    for (const key of keys) {
      if (typeof key !== 'string') invalid('a symbol key',depth)
      if (array) {
        if (key === 'length') continue
        // Normal arrays enumerate indices in order. A proxy may reorder
        // its own keys, but each one must still be a canonical array index.
        if (key !== String(index++) && (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= length))
          invalid('an extended array',depth)
      }
      const item = Object.getOwnPropertyDescriptor(current,key)
      if (!item?.enumerable || !Object.hasOwn(item,'value')) invalid('a non-enumerable or computed property',depth)
      path[depth] = key
      const value = visit(item.value,depth+1)
      // Define inherited names (including __proto__) as ordinary data.
      // This also avoids invoking setters on the built-in prototypes.
      if (key in copy) Object.defineProperty(copy,key,{value,enumerable:true,writable:true,configurable:true})
      else copy[key] = value
    }
    parents.pop()
    return copy
  }
  const data = visit(value,0)
  // Do not let a global toJSON hook on the built-in prototypes affect
  // hydration. This rare case still gets a normal JSON tree for rendering.
  if ('toJSON' in Object.prototype || 'toJSON' in Array.prototype) {
    const json = JSON.stringify(strip(data))
    return {json,data:JSON.parse(json)}
  }
  return {json:JSON.stringify(data),data}
}

function strip(value) {
  if (value && typeof value === 'object') {
    Object.setPrototypeOf(value,null)
    for (const key of Object.keys(value)) strip(value[key])
  }
  return value
}

export function serialize(value) {
  return dataSnapshot(value).json
}

const escapes = { '<': '\\u003c', '>': '\\u003e', '&': '\\u0026', '\u2028': '\\u2028', '\u2029': '\\u2029' }
export const escapeJSON = json => json.replace(/[<>&\u2028\u2029]/g, ch => escapes[ch])
export const escapeHTML = value => String(value).replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
