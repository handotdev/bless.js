// Renderer experiments apply only to the private server graph. None
// changes the CSS, hydration code, route list, React renderer or loader.
import {replace} from './shared.mjs'

const href=String.raw`// The HTTP transport has already checked that target is an absolute path.
// Reuse only the last canonical origin. Every other byte of the request
// still belongs to this request. The general parser handles dot segments,
// unusual characters, backslashes, escapes needing normalization and Unicode.
let previousOrigin, normalizedOrigin
function requestHref(origin, target) {
  if (!target.startsWith('/') || /[^A-Za-z0-9_~%!?&$()*+,=:@\/;-]|%2e/i.test(target))
    return new URL(origin + target).href
  if (origin !== previousOrigin) {
    const value = new URL(origin).origin
    if (origin.length > 300) return value + target
    previousOrigin = origin
    normalizedOrigin = value
  }
  return normalizedOrigin + target
}
`
const timing=`    const { modules, load, render, handler } = this.timings
    let timing = ''
    if (modules !== undefined) timing += 'modules;dur=' + modules + ', '
    if (load !== undefined) timing += 'load;dur=' + load + ', '
    if (render !== undefined) timing += 'render;dur=' + render + ', '
    timing += 'handler;dur=' + handler`
const phases=`      }
      // Without an explicit shared policy the request always owns its data.
      // The loader stays asynchronous. Skip cache keys and two promise layers.
      const result = route.seconds
        ? await cache.read(route.id + ' ' + request.url, route.seconds, request, read)
        : await read(signal, false)
      signal.throwIfAborted()
      call.time('load', before)
      dataJSON = result.json
      headers = result.headers
      call.cache = route.seconds ? result.decision : 'fresh'`

export const toggles={
  base:[],url:['url'],tasks:['tasks'],timing:['timing'],single:['single'],
  request:['url','single'],server:['tasks','timing'],total:['url','tasks','timing','single']
}
export function renderVariant(name,file,input){
  const on=feature=>toggles[name].includes(feature)
  let code=input
  if(file==='src/standalone/web-http.mjs'){
    if(on('single'))code=replace(code,"  get(name) { return this.#values.get(nameOf(name))?.join(', ') ?? null }",
      "  get(name) {\n    const values = this.#values.get(nameOf(name))\n    return !values ? null : values.length === 1 ? values[0] : values.join(', ')\n  }")
    if(on('url'))code=replace(code,'this.url = prior?.url ?? new URL(input).href',
      'this.url = prior?.url ?? (init[transportHeaders] === true ? input : new URL(input).href)')
  }
  if(file==='src/standalone/renderer.mjs'){
    if(on('url')){
      code=replace(code,'function incoming(',href+'\nfunction incoming(')
      code=replace(code,"return new Request((origin ?? 'http://' + host) + target, {",
        "return new Request(requestHref(origin ?? 'http://' + host, target), {")
    }
    if(on('timing'))code=replace(code,/    const timing = Object[.]entries[^\n]*/,timing)
    if(on('tasks')){
      code=replace(code,"      const result = await cache.read(route.id + ' ' + request.url, route.seconds, request, async (workSignal, shared) => {",
        '      const read = async (workSignal, shared) => {')
      code=replace(code,/      \}\)\n      signal\.throwIfAborted\(\)\n      call\.time\('load', before\)\n      dataJSON = result\.json\n      headers = result\.headers\n      call\.cache = result\.decision/,phases)
    }
  }
  return code
}
export const testingOnly={href}
