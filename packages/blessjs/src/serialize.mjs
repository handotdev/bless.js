// A shared, empty prototype lets records with the same keys reuse their shape.
// No Object.prototype setters (including __proto__) or inherited JSON hooks
// are reachable while constructing and encoding the private snapshot.
function Snapshot() {}
Snapshot.prototype = Object.freeze(Object.create(null))

const scalar = value => value === null || typeof value === 'string' || typeof value === 'boolean' ||
  (typeof value === 'number' && Number.isFinite(value) && !Object.is(value, -0))

// Copy only validated descriptors. Never read a value a second time from the
// application object. Track the active path only, and format it on failure.
function validatedCopy(value, records, isProxy, plan) {
  if (scalar(value)) return value
  const parents = [], path = []
  function invalid(reason, depth) {
    let at = 'data'
    for (let i = 0; i < depth; i++) at += Array.isArray(parents[i]) ? '[' + path[i] + ']' : '.' + path[i]
    throw new TypeError(`load() returned ${reason} at ${at}. Return JSON data only.`)
  }
  function copy(current, depth) {
    if (typeof current !== 'object') invalid(typeof current === 'number' ? 'a non-JSON number' : typeof current, depth)
    if (parents.includes(current)) invalid('a cycle', depth)
    parents.push(current)
    const proto = Object.getPrototypeOf(current)
    const array = Array.isArray(current)
    if (array ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) invalid('a class instance', depth)
    // Looking up string keys separately is faster for ordinary records.
    // Only split the symbol check out when the host can rule out a Proxy.
    // Proxies must see exactly one ownKeys call, in the original order.
    const ordinary = isProxy && !isProxy(current)
    const names = ordinary && proto === Object.prototype && Object.getOwnPropertySymbols(current).length === 0
      ? Object.getOwnPropertyNames(current) : Reflect.ownKeys(current)
    const count = array ? names.length - 1 : names.length
    if (array && Object.getOwnPropertyDescriptor(current,'length')?.value !== count)
      invalid('a sparse or extended array',depth)
    // On a real array, indices precede length and every extra key follows
    // it. With length last and the count checked, all indices are present.
    const dense = array && ordinary && names[count] === 'length'
    const end = dense ? count : names.length
    const result = array ? Object.setPrototypeOf(new Array(count), null) : new Snapshot()
    let index = 0
    for (let i = 0; i < end; i++) {
      let key = names[i]
      if (dense) key = i
      else if (typeof key !== 'string') invalid('a symbol key',depth)
      else if (array) {
        if (key === 'length') continue
        // A proxy may reorder its own keys. Still require a complete
        // set of canonical indices, without asking it to enumerate twice.
        if (key === String(index)) key = index
        else if (!/^(0|[1-9]\d*)$/.test(key) || Number(key) >= count)
          invalid('an extended array',depth)
        index++
      }
      const field = Object.getOwnPropertyDescriptor(current, key)
      if (!field?.enumerable || !Object.hasOwn(field, 'value')) invalid('a non-enumerable or computed property', depth)
      const item = field.value
      if (depth < 96 && scalar(item)) result[key] = item
      else {
        path[depth] = key
        if (depth === 96) invalid('deeply nested data', depth + 1)
        result[key] = copy(item, depth + 1)
      }
      // Leave wide collections on the native JSON encoder. Track only the
      // small containers between a large string and the root of this copy.
      if (plan && count <= 128 && (largeText(item) || plan.branches?.has(result[key])))
        (plan.branches ??= new Set()).add(result)
    }
    parents.pop()
    records?.push(result)
    return result
  }
  return copy(value, 0)
}

export function serialize(value) {
  return JSON.stringify(validatedCopy(value))
}

// Node 22 spends a sizeable fraction of a large loader reply copying and
// quoting strings. A validated string needs no JSON work if it contains no
// control, quote, backslash or surrogate. Never run this on app objects.
// More recent engines have their own faster JSON string encoder.
const node22 = typeof process === 'object' && process?.versions?.node?.startsWith('22.')
const largeText = value => typeof value === 'string' && value.length >= 8192

function snapshotJSON(value, branches) {
  if (largeText(value) && !/[\x00-\x1f"\\\ud800-\udfff]/.test(value)) return '"' + value + '"'
  if (!branches?.has(value)) return JSON.stringify(value)
  if (Array.isArray(value)) {
    let text = '['
    for (let i = 0; i < value.length; i++) text += (i ? ',' : '') + snapshotJSON(value[i], branches)
    return text + ']'
  }
  let text = '{'
  for (const key of Object.keys(value))
    text += (text.length > 1 ? ',' : '') + JSON.stringify(key) + ':' + snapshotJSON(value[key], branches)
  return text + '}'
}

// For request-local HTML only, hand React the same validated values without
// parsing the JSON again. Restore ordinary JSON.parse prototypes only AFTER
// encoding. Shared loads and navigations retain just the immutable bytes.
export function encodeLoader(value, renderHere, isProxy) {
  const records = renderHere ? [] : undefined
  const plan = node22 && isProxy ? { branches:null } : undefined
  const data = validatedCopy(value, records, isProxy, plan)
  const json = plan && (plan.branches || largeText(data)) ? snapshotJSON(data, plan.branches) : JSON.stringify(data)
  if (!records) return { json, data: undefined }
  for (let i = 0; i < records.length; i++) {
    const record = records[i]
    Object.setPrototypeOf(record, Array.isArray(record) ? Array.prototype : Object.prototype)
  }
  return { json, data }
}

const escapes = { '&': '\\u0026', '<': '\\u003c', '>': '\\u003e', '\u2028': '\\u2028', '\u2029': '\\u2029' }
const scriptCharacters = Object.keys(escapes)

export function escapeJSON(json) {
  // Native character searches can skip the regex scan on large plain
  // snapshots. Keep one replacement pass even for markup-heavy strings.
  if (json.length >= 1024 && !scriptCharacters.some(ch => json.includes(ch))) return json
  return json.replace(/[<>&\u2028\u2029]/g, ch => escapes[ch])
}

export const escapeHTML = value => String(value).replace(/[&<>"']/g, ch =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
