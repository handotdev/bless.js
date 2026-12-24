// Independent server-only experiments. Each transformation has a checked
// input from the packaged SDK. The browser build uses the unchanged sources.
import {replace} from './shared.mjs'
import {renderVariant,toggles} from './render.mjs'

export const files=['src/standalone/web-base.mjs','src/standalone/web-http.mjs','src/standalone/renderer.mjs']
const all=['hex','loaded','verbs','incoming','trail']
export const experiments={
  ...Object.fromEntries(Object.keys(toggles).map(k=>[k,{start:k,add:[]}])),
  ...Object.fromEntries(all.map(k=>[k,{start:'total',add:[k]}])),
  basics:{start:'total',add:['hex','loaded']},
  lean:{start:'total',add:['hex','verbs']},
  everything:{start:'total',add:all}
}

// Keep the randomness source and UUID bit layout. Avoid allocating a
// temporary array and formatting every byte for every call.
const format=`const byteHex = Array.from({length:256}, (_, n) => n.toString(16).padStart(2, '0'))
export function hex(bytes) {
  let value = ''
  for (let i = 0; i < bytes.length; i++) value += byteHex[bytes[i]]
  return value
}`

// Keep a single promise per route while it is initializing. Once imports
// settle, use the same live module namespace objects without scheduling an
// additional await. Never retain a request or a loader result here.
const modules=`    let entry = imported.get(route.id)
    if (!entry) {
      entry = {loading: Promise.resolve(modules[route.id]()), ready: undefined}
      imported.set(route.id, entry)
      entry.loading.catch(() => {
        if (imported.get(route.id) === entry) imported.delete(route.id)
      })
    }
    const components = entry.ready ?? (entry.ready = await entry.loading)`

// Always test the current live exports. Build the Allow value only when it
// will be used. In particular, preserve the implicit GET fallback for HEAD.
const methods=`      const method = call.method
      if (!httpMethods.includes(method) || typeof page[method] !== 'function') {
        const methods = allowed(page)
        const allow = { allow:methods.join(', ') }
        if (!methods.includes(method)) return call.problem(405, allow)
        if (method === 'OPTIONS' && !page.OPTIONS) return call.send(204, null, allow)
      }`

// Construct the incoming collection in one pass. Keep the header validator
// and coalesce repeated Cookie lines before trimming, as in the shared path.
const inbound=`function filter(headers) {
  const pairs = []
  for (const [key, value] of headers) {
    const name = key.toLowerCase()
    if (!skip.has(name) && !name.startsWith('x-bless-')) pairs.push([name, value])
  }
  return pairs
}

function fromTransport(pairs) {
  const headers = new Headers()
  let cookie
  for (const [key, value] of pairs) {
    const name = key.toLowerCase()
    if (skip.has(name) || name.startsWith('x-bless-') || name === 'forwarded' ||
        name === 'x-real-ip' || name.startsWith('x-forwarded-')) continue
    if (name === 'cookie') cookie = cookie === undefined ? value : cookie + '; ' + value
    else headers.append(name, value)
  }
  if (cookie !== undefined) headers.set('cookie', cookie)
  return headers
}`

// Only a rejected value needs a printable path. Keep the strict descriptor
// checks, depth bound and cycle checks, but carry the path in two reusable
// request-local stacks instead of building a string on every property.
export function deferPath(serialize){
  let code=replace(serialize, /  function visit\(current, at, depth\) \{[^]*?(?=    if \(depth >)/,`  const fields = [], arrays = []
  function invalid(reason, depth) {
    let at = 'data'
    for (let i = 0; i < depth; i++) at += arrays[i] ? '[' + fields[i] + ']' : '.' + fields[i]
    throw new TypeError('load() returned ' + reason + ' at ' + at + '. Return JSON data only.')
  }
  function visit(current, depth) {
`)
  code=code.replaceAll(/( invalid\((?:'[^']+'|typeof current))\)/g,'$1, depth)')
  code=replace(code,'    for (const key of keys) {','    arrays[depth] = array\n    for (const key of keys) {')
  code=replace(code,/      visit\(descriptor\.value,[^\n]*/,'      fields[depth] = key\n      visit(descriptor.value, depth + 1)')
  code=replace(code,"  visit(value, 'data', 0)",'  visit(value, 0)')
  return code
}

export function update(name,file,input,serializer){
  const {start,add}=experiments[name]
  let code=renderVariant(start,file,input)
  if(file==='src/standalone/web-base.mjs'&&add.includes('hex')){
    code=replace(code,/export const hex = [^\n]*/,format)
  }
  if(file==='src/standalone/renderer.mjs'){
    if(add.includes('loaded'))code=replace(code,/    if \(!imported\.has\(route\.id\)\)[^]*?    const components = await imported\.get\(route\.id\)/,modules)
    if(add.includes('verbs'))code=replace(code,/      const methods = allowed\(page\)[^]*?(?=\n      const handler =)/,methods)
    if(add.includes('incoming')){
      code=replace(code,/function filter\(headers, incoming = false\)[^]*?\n\}/,inbound)
      code=replace(code,'new Headers(filter(pairs, true))','fromTransport(pairs)')
    }
    if(add.includes('trail')){
      const improved=deferPath(serializer.slice(0,serializer.indexOf('const escapes = '))).replace('export function','function')
      code=replace(code,"import { serialize } from '../serialize.mjs'",improved)
    }
  }
  return code
}
