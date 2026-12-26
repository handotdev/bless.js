// Loaded once per embedded runtime. Blood chooses the route. JS validates
// that choice, extracts parameters and runs only that module chain.
import './globals.mjs'
import { renderToString } from 'react-dom/server.edge'
import { SharedDataCache } from './shared-cache.mjs'
import { DataCache, hasCredentials, isSharedCacheHeader } from '../cache.mjs'
import { documentFallback, needsDocument, prepareDocument, problemDetails, problemDocument } from '../document.mjs'
import { pathname, parameters } from '../match.mjs'
import { requestOrigin, transportOnly, validAuthority } from '../origin.mjs'
import { encodeLoader } from '../serialize.mjs'
import { pageTree } from '../tree.mjs'
import { native } from './web-base.mjs'
import { databaseFailure } from './db-errors.mjs'
import { responsePayload, transportHeaders } from './web-http.mjs'

const httpMethods = ['GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS']
const skip = new Set(['connection','keep-alive','transfer-encoding','content-length','upgrade','te','trailer',
  'proxy-connection','proxy-authorization','proxy-authenticate','x-vessel-request-id'])
const json = 'application/json; charset=utf-8'
const html = 'text/html; charset=utf-8'
const advice = {
  modules: 'Check server imports and top-level initializers.',
  load: 'Check the data source and throw a Response for expected HTTP failures.',
  serialization: 'Return plain JSON data without cycles, class instances or undefined.',
  render: 'Check the component and data shape.',
  api: 'Check the method and return a Response.',
  stream: 'Check the response stream and send only byte chunks.'
}

function filter(headers, incoming) {
  const pairs = []
  let cookie
  for (const [key, value] of headers) {
    const name = key.toLowerCase()
    if (incoming && name === 'x-vessel-build') incoming.build = value
    if (skip.has(name) || name.startsWith('x-bless-') ||
      (incoming && transportOnly(name))) continue
    // Node's HTTP parser joins split Cookie lines with semicolons. A comma
    // would turn the second cookie into part of the preceding value.
    if (incoming && name === 'cookie') {
      if (cookie) cookie[1] += '; ' + value
      else pairs.push(cookie = [name, value])
    } else pairs.push([name, value])
  }
  return pairs
}

// The HTTP transport has already checked that target is an absolute path.
// Reuse only the last canonical origin. Every other byte of the request
// still belongs to this request. The general parser handles dot segments,
// unusual characters, backslashes, escapes needing normalization and Unicode.
let previousOrigin, normalizedOrigin, validatedHost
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

function incoming(call, target, pairs, body, configured) {
  const headers = new Headers(filter(pairs, call))
  const host = headers.get('host') ?? 'localhost'
  // Reuse only the grammar check for an identical Host. Never retain an
  // incoming request, credentials or an invalid authority between calls.
  if (host !== validatedHost) {
    if (!validAuthority(host)) throw new TypeError('Invalid host.')
    validatedHost = host
  }
  const origin = configured?.origin
  if (configured) headers.set('host', configured.host)
  // Every page is already private. Only API response policy needs a
  // credential check here. The loader cache has its own eligibility check.
  if (call.api) call.private = hasCredentials(headers)
  call.navigation = ['application/vnd.vessel+json','application/vnd.bless+json'].includes(headers.get('accept'))
  return new Request(requestHref(origin ?? 'http://' + host, target), {
    [transportHeaders]:true, headers, method:call.method, signal:call.controller.signal,
    body:call.method === 'HEAD' || call.method === 'GET' || !body?.length ? null : body
  })
}

function allowed(page) {
  const result = httpMethods.filter(name => typeof page[name] === 'function')
  if (result.includes('GET') && !result.includes('HEAD')) result.push('HEAD')
  if (!result.includes('OPTIONS')) result.push('OPTIONS')
  return result
}

// Native diagnostics accept only these category indexes and a numeric
// SQLite result code. Never pass an arbitrary thrown value to the logger.
const phases = ['request','modules','load','serialization','render','api','stream']
const operations = ['none','open','wal','exec','get','all','run']
const causes = ['exception','sqlite_busy','sqlite','deadline','cpu','capacity','transaction']

class Call {
  controller = new AbortController()
  begin = native.now()
  timings = {}
  phase = 'modules'
  cache = 'none'
  navigation = false
  committed = false
  done = false
  reader
  constructor(id, method, api) {
    this.id = id
    this.method = method
    this.api = api
  }
  time(key, since) {
    this.timings[key] = Math.round((native.now() - since) * 1000) / 1000
  }
  issue(cause, db) {
    if (typeof native.issue === 'function') {
      native.issue(this.id, phases.indexOf(this.phase), causes.indexOf(cause), db?.code ?? 0,
        operations.indexOf(db?.operation ?? 'none'))
    } else native.log('Bless · ' + this.phase + ' failed. ' + advice[this.phase])
  }
  headers(status, source, type) {
    // The common case is a page without application response headers.
    // Preserve duplicate cookies, custom Vary and other headers on the full path.
    let pairs, headers
    if (type && (!source || (source instanceof Headers && Headers.empty(source)))) {
      pairs = [['cache-control','private, no-store'], ['content-type',type], ['vary','Accept, Accept-Encoding']]
    } else {
      headers = new Headers(source)
      if (type || !this.api || this.private || headers.has('set-cookie')) {
        for (const name of [...headers.keys()]) if (isSharedCacheHeader(name)) headers.delete(name)
        headers.set('cache-control', 'private, no-store')
      }
      if (type) {
        headers.set('content-type', type)
        headers.append('vary', 'Accept, Accept-Encoding')
      }
      if (!headers.has('cache-control')) headers.set('cache-control','no-store')
    }
    this.time('handler', this.begin)
    const { modules, load, render, handler } = this.timings
    let timing = ''
    if (modules !== undefined) timing += 'modules;dur=' + modules + ', '
    if (load !== undefined) timing += 'load;dur=' + load + ', '
    if (render !== undefined) timing += 'render;dur=' + render + ', '
    timing += 'handler;dur=' + handler
    if (headers) {
      headers.set('server-timing', timing)
      pairs = filter(headers)
    } else pairs.push(['server-timing',timing])
    pairs.push(['x-bless-cache', this.cache])
    if (native.tracing && typeof native.trace === 'function') {
      const { modules = -1, load = -1, render = -1 } = this.timings
      const kind = this.api ? 'api' : this.navigation ? 'data' : 'html'
      try { native.trace(this.id, kind, status, modules, load, render, this.cache) }
      catch { native.log('Bless · Could not record request timings.') }
    }
    return pairs
  }
  send(status, body, headers, type) {
    if (this.done) return
    native.respond(this.id, status, this.headers(status, headers, type), body)
    this.done = true
  }
  problem(status, headers) {
    if (this.done) return
    if (this.committed) {
      native.fail(this.id)
      this.done = true
      return
    }
    const error = problemDetails(status)
    const asJSON = this.api || this.navigation
    const body = asJSON ? JSON.stringify({error}) : problemDocument(error)
    this.send(status, body, headers, asJSON ? json : html)
  }
  abort() {
    this.done = true
    this.controller.abort()
    this.reader?.cancel().catch(() => {})
  }
  async respond(response) {
    if (!(response instanceof Response)) throw new TypeError('An API handler must return a Response.')
    const {status, headers} = response
    const body = responsePayload(response)
    if (!(body instanceof ReadableStream)) return this.send(status, body, headers)
    this.phase = 'stream'
    if (this.method === 'HEAD') {
      await body.cancel()
      return this.send(status, null, headers)
    }
    const reader = this.reader = body.getReader()
    try {
      while (!this.done) {
        const item = await reader.read()
        if (this.done) return
        if (item.done) {
          if (!this.committed) return this.send(status, null, headers)
          native.end(this.id)
          this.done = true
          return
        }
        if (!(item.value instanceof Uint8Array)) throw new TypeError('Expected bytes in a Response stream.')
        if (!item.value.length) continue
        // Delay commitment so a failing first read still becomes an HTTP 500.
        if (!this.committed) {
          native.start(this.id, status, this.headers(status, headers))
        }
        const ok = await new Promise(resolve => {
          native.write(this.id, item.value, resolve)
          // start only stages headers. A rejected first write has put no
          // bytes on the wire, so it can still become a normal error.
          this.committed = true
        })
        if (!ok) return this.abort()
        this.lastWrite = native.now()
      }
    } catch (error) {
      reader.cancel().catch(() => {})
      throw error
    } finally {
      this.reader = undefined
      reader.releaseLock()
    }
  }
}

export function install(manifest, modules, {runAction,renderWidgets} = {}) {
  let origin
  try { origin = requestOrigin(native.env('VESSEL_ORIGIN') ?? native.env('BLESS_ORIGIN')) }
  catch (error) { native.log(error.message); throw error }
  const routes = new Map(manifest.routes.map(route => [route.id, route]))
  const imported = new Map()
  const templates = new Map()
  const active = new Map()
  const cache = native.workers > 1 ? new SharedDataCache(native) : new DataCache()
  const actionCache = runAction && manifest.routes.some(route=>route.seconds) ? cache : null
  globalThis[Symbol.for('bless.invalidate')] = () => cache.clear()

  function release(call) {
    if (active.get(call.id) !== call) return
    active.delete(call.id)
    if (call.deadline !== undefined) native.cancelTimer(call.deadline)
  }
  globalThis.__blessCancel = id => {
    const call = active.get(id)
    if (call) { release(call); call.abort() }
  }

  async function render(call, route, params, request) {
    const signal = request.signal
    const start = native.now()
    native.executing?.(call.id)
    if (!imported.has(route.id)) {
      const loading = Promise.resolve(modules[route.id]())
      imported.set(route.id, loading)
      loading.catch(() => {
        if (imported.get(route.id) === loading) imported.delete(route.id)
      })
    }
    const components = await imported.get(route.id)
    signal.throwIfAborted()
    call.time('modules', start)
    const page = components.at(-1)
    if (route.kind === 'api') {
      const methods = allowed(page)
      const allow = { allow:methods.join(', ') }
      if (!methods.includes(call.method)) return call.problem(405, allow)
      if (call.method === 'OPTIONS' && !page.OPTIONS) return call.send(204, null, allow)
      const handler = page[call.method] ?? page.GET
      const before = native.now()
      call.phase = 'api'
      let result
      native.executing?.(call.id)
      try { result = await handler(request, {params}) }
      catch (error) {
        if (!(error instanceof Response)) throw error
        result = error
      }
      signal.throwIfAborted()
      call.time('load', before)
      return call.respond(result)
    }
    let dataJSON = 'null', ownData, headers, submission
    if (call.method === 'POST') {
      const before = native.now()
      call.phase = 'api'
      native.executing?.(call.id)
      const result = await runAction(page.action, request, params, actionCache, call.navigation)
      signal.throwIfAborted()
      call.time('load', before)
      if (!result.request) return call.send(303, null, result.headers)
      submission = result
      headers = result.headers
      request = result.request
    }
    if (call.navigation && needsDocument(manifest, call.build, request.headers.get('sec-fetch-dest')))
      return call.send(submission?.feedback ? 422 : 200, JSON.stringify(documentFallback(submission?.actionData)), headers, json)
    if (route.loader) {
      const before = native.now()
      call.phase = 'load'
      const read = async (workSignal, shared) => {
        const headers = submission?.headers ?? new Headers()
        const loaderRequest = shared ? new Request(request, {method:'GET', headers:[], signal:workSignal}) : request
        native.executing?.(call.id)
        const data = await page.load({params, request:loaderRequest, headers})
        native.executing?.(call.id)
        call.phase = 'serialization'
        // A coalesced read must give every observer its own object graph.
        const encoded = encodeLoader(data, !shared && !call.navigation)
        ownData = encoded.data
        return { json:encoded.json, headers }
      }
      // Without an explicit shared policy the request always owns its data.
      // The loader stays asynchronous. Skip cache keys and two promise layers.
      const result = route.seconds && !submission
        ? await cache.read(route.id + ' ' + request.url, route.seconds, request, read)
        : await read(signal, false)
      signal.throwIfAborted()
      call.time('load', before)
      dataJSON = result.json
      headers = result.headers
      call.cache = route.seconds && !submission ? result.decision : 'fresh'
    }
    let template = templates.get(route.id)
    if (!template) {
      const info = {build:manifest.id, route:route.browser, index:manifest.index}
      template = {
        prefix: JSON.stringify(info).slice(0, -1) + ',"data":',
        document: prepareDocument(manifest, route)
      }
      templates.set(route.id, template)
    }
    const feedback = submission?.feedback
    const status = feedback ? 422 : 200
    const snapshot = (call.navigation || (route.js.length && !route.browser.islands)) &&
      template.prefix + dataJSON + (feedback ? ',"actionData":' + feedback + '}' : '}')
    if (call.navigation) return call.send(status, snapshot, headers, json)
    const before = native.now()
    call.phase = 'render'
    native.executing?.(call.id)
    const data = ownData === undefined ? JSON.parse(dataJSON) : ownData, actionData = submission?.actionData
    const view = route.browser.islands && renderWidgets(components,data,actionData,route.browser.islands,renderToString)
    const markup = view ? view.markup : renderToString(pageTree(components,data,actionData))
    const output = template.document(markup, view ? view.state : snapshot)
    call.time('render', before)
    call.send(status, output, headers, html)
  }

  globalThis.__blessDispatch = async (id, routeId, method, target, pairs, body) => {
    const route = routes.get(routeId)
    const call = new Call(id, method, route?.kind === 'api')
    const path = pathname(target)
    if (!path) return call.problem(400)
    const params = route && parameters(route.pattern, path)
    if (!params) return call.problem(404)
    if (body?.length > 1024 * 1024) return call.problem(413)
    let request
    try { request = incoming(call, target, pairs, body, origin) }
    catch { return call.problem(400) }
    if (route.kind === 'page' && method !== 'GET' && method !== 'HEAD' &&
        !(route.browser?.action && method === 'POST'))
      return call.problem(405, {allow:route.browser?.action ? 'GET, HEAD, POST' : 'GET, HEAD'})
    active.set(id, call)
    try {
      try {
        const expire = () => {
          if (active.get(id) !== call) return
          // Reschedule at most once per idle window. The native transport
          // independently enforces an absolute limit on long connections.
          if (call.lastWrite !== undefined) {
            const left = Math.ceil(9000 - (native.now() - call.lastWrite))
            if (left > 0) {
              try {
                call.deadline = native.timer(left, expire)
                return
              } catch {
                active.delete(id)
                call.issue('capacity')
                try { call.problem(503) } finally { call.abort() }
                return
              }
            }
          }
          active.delete(id)
          call.issue('deadline')
          try { call.problem(504) } finally { call.abort() }
        }
        call.deadline = native.timer(9000, expire)
      } catch {
        call.issue('capacity')
        return call.problem(503, {'retry-after':'1'})
      }
      await render(call, route, params, request)
    } catch (error) {
      if (call.done) return
      // A thrown Response can itself have invalid getters or oversized
      // headers. Fall through to a clean error before releasing the timer.
      try {
        if (!call.committed && error instanceof Response) {
          const {status, headers} = error
          if (status >= 300 && status < 400 && headers.has('location')) return call.send(status, null, headers)
          return call.problem(status, headers)
        }
      } catch { /* use only framework-owned headers below */ }
      const db = databaseFailure(error)
      call.issue(db ? db.busy ? 'sqlite_busy' : 'sqlite' : 'exception', db)
      if (db?.busy) return call.problem(503, {'retry-after':'1'})
      call.problem(500)
    } finally { release(call) }
  }
}
