import { createServer } from 'node:http'
import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isProxy } from 'node:util/types'
import { renderToString } from 'react-dom/server'
import { DataCache, publicRead } from './cache.mjs'
import { prerenderFiles } from './manifest.mjs'
import { runAction } from './action.mjs'
import { multipartFields } from './multipart.mjs'
import { pageTree } from './tree.mjs'
import { renderWidgets } from './widget-server.mjs'
import { pathname, parameters, serverRouter } from './match.mjs'
import { staticStore, serveStatic } from './assets.mjs'
import {
  compressionBudget, htmlDocument, json, methodError, navigation, outgoing, prepareBody, problem, send, sendBody, webResponse
} from './responses.mjs'
import { encodeLoader } from './serialize.mjs'
import { accessLog, accessLogEnabled, roundMs, traceLog } from './trace.mjs'
import { requestOrigin, transportOnly, validAuthority } from './origin.mjs'
import { documentFallback, needsDocument, preparePage, problemDetails } from './document.mjs'
import { deferredLoader, streamPage } from './stream-page.mjs'
import { prepareRouting, routeRedirect } from './routing-config.mjs'
import { devFailure, failureDetails } from './dev-diagnostics.mjs'
import { defaultBodyBytes, responseDeadline, serverLimits, uploadBudget } from './server-limits.mjs'
import { shutdownScope } from './shutdown.mjs'

const timingFields = ['routing', 'ingress', 'modules', 'load', 'render', 'handler', 'compilation']
const methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']
const MAX_TARGET = 8192
const skipped = new Set(['connection', 'keep-alive', 'transfer-encoding', 'content-length', 'upgrade', 'te', 'trailer', 'expect'])
const invalidation = Symbol.for('bless.invalidate')
const compress = compressionBudget()

function toRequest(req, signal, configured, route, body) {
  const origin = configured?.origin ?? 'http://' + (req.headers.host ?? 'localhost')
  const url = origin + req.url
  const pageRead = route.kind === 'page' && (req.method === 'GET' || req.method === 'HEAD')
  if ((pageRead && (!route.loader || (route.omitRequest === true && !route.stream && !route.seconds))) ||
      (route.kind === 'api' && req.method === 'GET' && route.omitGetRequest === true)) {
    // The handler cannot observe a Request. Still reject authorities
    // that pass the HTTP grammar but fail URL parsing, just as Request would.
    if (!URL.canParse(url)) throw new Response(null, { status: 400 })
    return
  }
  try {
    // A live read owns its Web Request immediately. Fill its headers once
    // instead of building and then copying a second collection.
    const live = !route.seconds && (req.method === 'GET' || req.method === 'HEAD')
      ? new Request(url, { method: req.method, signal }) : undefined
    const headers = live?.headers ?? new Headers()
    for (const key of Object.keys(req.headers)) {
      if (skipped.has(key) || transportOnly(key) || (configured && key === 'host')) continue
      headers.set(key, req.headers[key])
    }
    if (configured) headers.set('host', configured.host)
    if (live) return live
    // The cache needs a canonical URL, normalized headers and cancellation.
    // Construct the Web Request only if this read actually runs a loader.
    if (pageRead && route.seconds)
      return { url: new URL(url).href, method: req.method, headers, signal }
    const request = new Request(url, { method: req.method, headers, body, signal })
    // A page action needs both parsed fields and an untouched Web Request.
    if (route.kind === 'page' && req.method === 'POST') return { request, bytes: body }
    return request
  } catch { throw new Response(null, { status: 400 }) }
}

async function receiveRequest(req, signal, configured, route, bodyBytes) {
  let body
  if (req.method !== 'GET' && req.method !== 'HEAD' && (req.headers['content-length'] || req.headers['transfer-encoding'])) {
    let size = 0
    // Bound the retained buffer even when an upload arrives in many small chunks.
    const bytes = Buffer.allocUnsafe(Number(req.headers['content-length'] ?? bodyBytes))
    // Preserve the socket for a 413 on a chunked overflow.
    for await (const part of req.iterator({ destroyOnReturn: false })) {
      signal.throwIfAborted()
      if (part.length > bytes.length - size) throw new Response(null, { status: 413 })
      part.copy(bytes, size)
      size += part.length
    }
    body = bytes.subarray(0, size)
  }
  return toRequest(req, signal, configured, route, body)
}

function apiMethods(module) {
  const available = methods.filter(method => typeof module[method] === 'function')
  if (available.includes('GET') && !available.includes('HEAD')) available.push('HEAD')
  if (!available.includes('OPTIONS')) available.push('OPTIONS')
  return available
}

function appState(directory, manifest, engine, metadata) {
  const match = serverRouter(manifest.routes)
  const routing = prepareRouting(manifest.routing)
  const byId = new Map(manifest.routes.map(r => [r.id, r]))
  const special = new Map(manifest.routes.filter(r => r.special).map(r => [r.special, r]))
  const prebuilt = engine === 'node' && manifest.prerendered?.length
  const files = prebuilt ? manifest.assets.concat(manifest.pageFiles ?? prerenderFiles(manifest)) : manifest.assets
  const assets = staticStore(directory, files, !manifest.dev && engine === 'node', !manifest.dev)
  if (manifest.memory) {
    manifest.memory.activate()
    for (const entry of assets.values()) {
      const path = entry.file.slice(directory.length + 1)
      if (entry.kind === 'public') entry.file = join(manifest.memory.root, path)
      else entry.raw = manifest.memory.browser.get(path)
    }
  }
  const cache = new DataCache()
  const log = traceLog(metadata, manifest.id)
  const origin = requestOrigin(process.env.VESSEL_ORIGIN ?? process.env.BLESS_ORIGIN)
  const modules = new Map()
  function select(req, path) {
    if (engine === 'node' || req.headers['x-bless-route'] === '__router') return match(path)
    // Blood has selected the winner. Validate the chosen pattern and extract
    // parameters without running a second routing competition.
    const route = byId.get(req.headers['x-bless-route'])
    const params = route && parameters(route.pattern, path)
    return params ? { route, params } : null
  }
  function loadModules(route) {
    if (!modules.has(route.id)) {
      manifest.memory?.prepare(route.server)
      const pending = Promise.all(route.server.map(file => import(pathToFileURL(join(directory, file)))))
      modules.set(route.id, pending.then(components => {
        modules.set(route.id, components)
        return components
      }))
    }
    return modules.get(route.id)
  }
  const actionCache = manifest.routes.some(route=>route.seconds) ? cache : null
  return { manifest, cache, actionCache, log, select, assets, prebuilt, loadModules, origin, special, routing, templates: new Map() }
}

function changedBuild(req, manifest) {
  return needsDocument(manifest, req.headers['x-vessel-build'], req.headers['sec-fetch-dest'])
}

// Error pages receive only public, status-based details. Avoid running the
// failed loader again and fall back to the built-in UI if a layout fails.
async function pageFailure(app, req, res, status, changes, hint, issues) {
  const route = app.special.get(status === 404 ? '404' : 'error')
  const watch = changes?.id
  const { manifest } = app
  const fallback = () => problem(req, res, status, hint, watch, { boot: manifest.boot, issues })
  if (!route || (status !== 404 && status < 500) || !['GET','HEAD'].includes(req.method))
    return fallback()
  if (navigation(req) && changedBuild(req, manifest)) return json(req, res, status, documentFallback())
  manifest.memory?.begin()
  try {
    const components = await app.loadModules(route)
    const data = problemDetails(status)
    const snapshot = { build: manifest.id, route: route.browser, index: manifest.index, edit: watch, data, issues }
    const markup = renderToString(pageTree(components, data))
    if (res.headersSent || res.destroyed) return
    res.setHeader('Cache-Control', 'private, no-store')
    if (navigation(req)) return json(req, res, status, snapshot)
    return send(req, res, status, htmlDocument(markup, JSON.stringify(snapshot), manifest, route))
  } catch {
    return fallback()
  } finally { manifest.memory?.end() }
}

// Node keeps only the first Host in req.headers. Scan the original names
// without building a second map of every field and all its values.
function duplicateHost(fields) {
  let seen = false
  for (let i = 0; i < fields.length; i += 2) {
    const name = fields[i]
    if (name.length !== 4 || name.toLowerCase() !== 'host') continue
    if (seen) return true
    seen = true
  }
  return false
}

// Reserve a worst-case body for unknown-length uploads. Admission is per
// server and released on response close, including errors and disconnects.
export function requestBudget(engine, limit = uploadBudget, bodyBytes = defaultBodyBytes) {
  let reserved = 0
  let lastValidHost
  return (req, res) => {
    if (req.url.length > MAX_TARGET) return 414
    const host = req.headers.host
    const legacy = req.httpVersion === '1.0' || (engine === 'blood' && req.headers['x-bless-legacy'] === '1')
    if (duplicateHost(req.rawHeaders)) return 400
    // Reuse only the grammar check for one exact, bounded string.
    if (host === undefined) {
      if (!legacy) return 400
    } else if (host !== lastValidHost) {
      if (!validAuthority(host)) return 400
      lastValidHost = host
    }
    const size = Number(req.headers['content-length'] ?? 0)
    if (!Number.isSafeInteger(size) || size < 0) return 400
    if (size > bodyBytes) return 413
    const charge = req.headers['transfer-encoding'] ? bodyBytes : size
    if (!charge) return 0
    if (req.method === 'GET' || req.method === 'HEAD') return 400
    if (charge > limit - reserved) return 503
    reserved += charge
    res.once('close', () => { reserved -= charge })
    return 0
  }
}

function buildFailure(app, req, res, changes, route) {
  const issues = route?.kind === 'api' ? undefined : changes.issues
  return problem(req, res, 500, changes.error || undefined, changes.id, { boot: app.manifest.boot, issues })
}

// Blood owns the idle lifetime of its paired renderer socket. Node restores
// the active deadline on the next request. A second idle timer can race a
// fresh dispatch and turn the response into a 502.
function bloodIdle(req, res) {
  if (res.writableFinished && res.shouldKeepAlive && !req.socket.destroyed) req.socket.setTimeout(0)
}

export function startRuntime({ directory, manifest, engine, changes, metadata = directory, debug = false }) {
  const limits = serverLimits(engine)
  const observe = accessLogEnabled() ? accessLog(engine) : undefined
  let state = appState(directory, manifest, engine, metadata)
  const current = ()=>state
  globalThis[invalidation] = () => state.cache.clear()
  const admit = requestBudget(engine, uploadBudget, limits.bodyBytes)
  const shutdown = shutdownScope()
  let active = 0
  const requestTimeout = Math.max(10000, limits.requestMs + 1000)
  const server = createServer({ maxHeaderSize: 16384, headersTimeout: 10000, requestTimeout,
    keepAliveTimeout: 5000, connectionsCheckingInterval: 1000 }, (req, res) => {
    res.setHeader('X-Bless-Engine', engine)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const access = observe?.(req,res)
    const refusal = active >= 512 ? 503 : admit(req, res)
    if (refusal) {
      // Blood already holds the complete body, including dechunked requests.
      // If the app has a lower limit, drain those bounded bytes on the private
      // socket before replying. An early close can interrupt Blood's write.
      // Direct Node must still reject a declared length before a client sends.
      if (refusal === 413 && engine === 'blood' && Number(req.headers['content-length']) <= defaultBodyBytes) {
        res.once('close', () => bloodIdle(req, res))
        req.once('end', () => problem(req, res, refusal))
        return req.resume()
      }
      res.shouldKeepAlive = false
      return problem(req, res, refusal)
    }
    active++
    const controller = new AbortController()
    const observation = { bodyBytes: limits.bodyBytes, access }
    const policy = changes && pathname(req.url) === '/_bless/dev' ? { ...limits, requestMs: 9000 } : limits
    const deadline = responseDeadline(policy, () => {
      if (res.destroyed || res.writableFinished) return
      if (access) access.timeout = true
      observation.stopped?.(504)
      if (!req.complete) res.shouldKeepAlive = false
      controller.abort()
      problem(req, res, 504)
    })
    observation.progress = deadline.progress
    res.once('close', () => {
      active--
      deadline.close()
      if (!res.writableFinished) {
        observation.stopped?.(499)
        controller.abort()
      } else if (engine === 'blood') bloodIdle(req, res)
    })
    shutdown.run(handle, req, res, current, engine, controller.signal, changes, observation, debug).catch(() => {
      if (!res.destroyed) problem(req, res, 500)
    })
  })
  // Bound request headers by bytes and avoid silently dropping later fields.
  server.maxHeadersCount = 0
  server.maxConnections = 1024
  server.setTimeout(Math.max(requestTimeout, limits.streamIdleMs + 1000), socket => socket.destroy())
  return {
    server,
    update(next, activation) {
      const previous = state
      state = appState(directory, next, engine, metadata)
      // During first use another tab may still be fetching the previous
      // graph. Retain bounded immutable bytes only until the next file save.
      if (activation) {
        let left = 16 * 1024 * 1024
        for (const [path,entry] of previous.assets) {
          if (!entry.raw || state.assets.has(path) || entry.bytes>left) continue
          state.assets.set(path,entry)
          left -= entry.bytes
        }
      }
      previous.log.flush()
      previous.cache.clear()
      previous.manifest.memory?.retire()
    },
    async close() {
      state.log.flush()
      if (server.listening) {
        const timer = setTimeout(() => server.closeAllConnections(), 2500).unref()
        await new Promise(resolve => server.close(resolve))
        clearTimeout(timer)
        state.log.flush()
      }
      await shutdown.close()
    }
  }
}

async function handle(req, res, current, engine, signal, changes, observation, debug) {
  const start = performance.now()
  const receivedUs = engine === 'blood' ? Number(process.hrtime.bigint() / 1000n) : null
  let app = current()
  const path = pathname(req.url)
  if (!path) return problem(req, res, 400)
  if (changes && path === '/_bless/dev') {
    const frame = new URL(req.url, 'http://localhost').searchParams.get('frame')
    if (frame === null) return changes.poll(req, res)
    if (req.method !== 'GET') return methodError(req, res, ['GET'])
    return json(req, res, 200, app.manifest.memory?.locateBrowser(frame) ?? null)
  }
  if (changes?.error && !path.startsWith('/_bless/')) return buildFailure(app, req, res, changes, app.select(req, path)?.route)
  if (app.routing) {
    const redirect = routeRedirect(app.routing, req.url, path)
    if (redirect) {
      // A cross-origin fetch redirect may be blocked by CORS. Hand the URL
      // to the browser for a full document navigation in that case.
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Vary', 'Accept')
      if (req.method === 'GET' && navigation(req)) {
        res.setHeader('X-Bless-Redirect', '1')
        return json(req, res, 200, { redirect: redirect.location })
      }
      res.writeHead(redirect.status, { Location: redirect.location })
      return res.end()
    }
  }
  const asset = app.assets.get(path)
  if (asset) {
    if (engine === 'blood' && !['__assets','__public'].includes(req.headers['x-bless-route'])) return problem(req,res,404)
    if (!['GET', 'HEAD'].includes(req.method)) return methodError(req, res, ['GET','HEAD'])
    return serveStatic(req, res, asset)
  }
  // Never reconsider a Blood bypass. It may have removed a private header
  // while constructing the request for the React renderer.
  if (app.prebuilt) {
    const data = navigation(req)
    const page = app.assets.get((data ? 'json:' : 'html:') + req.url)
    if (page && publicRead(req) && !(data && changedBuild(req,app.manifest)))
      return serveStatic(req,res,page)
  }
  let match = app.select(req, path)
  if (!match) return pageFailure(app, req, res, 404, changes)
  const routeMs = engine === 'blood' ? Number(req.headers['x-bless-route-us']) / 1000 : performance.now() - start
  let compilation
  if (match.route.pending) {
    const before = performance.now()
    await changes.ensure(match.route.file)
    signal.throwIfAborted()
    app = current()
    match = app.select(req,path)
    if (!match) return pageFailure(app, req, res, 404, changes)
    if (changes.error || match.route.pending) return buildFailure(app, req, res, changes, match.route)
    compilation = roundMs(performance.now()-before)
  }
  const { route, params } = match
  const { access } = observation
  if (access) access.route = route.pattern
  const { manifest } = app
  const elapsedUs = receivedUs == null ? NaN : receivedUs - Number(req.headers['x-bless-sent-us'])
  const ingress = elapsedUs >= 0 && elapsedUs < 10000000 ? elapsedUs / 1000 : null
  let phase = 'import', loadMs = null, renderMs = null, moduleMs = null, phaseStart = start
  let reuse = { decision: 'none', reason: route.kind === 'api' ? 'API handler' : route.loader ? 'no reusable result' : 'no loader' }
  let traced
  const record = (status, stoppedAt) => {
    if (traced) return
    const timings = {
      routing: roundMs(Number.isFinite(routeMs) ? routeMs : null), ingress: roundMs(ingress),
      modules: roundMs(moduleMs), load: roundMs(loadMs), render: roundMs(renderMs),
      // Keep the existing handler span independent of response encoding.
      handler: roundMs((phase === 'compression' ? phaseStart : performance.now()) - start), compilation
    }
    if (!res.headersSent) {
      let header = ''
      for (const key of timingFields) {
        const value = timings[key]
        if (value != null) header += (header ? ', ' : '') + key + ';dur=' + value
      }
      res.setHeader('Server-Timing', header)
      res.setHeader('X-Bless-Cache', reuse.decision)
    }
    traced = app.log.record(req.url, {
      route: route.id, engine, method:req.method, status, stoppedAt,
      kind: route.kind === 'api' ? 'api' : navigation(req) ? 'data' : 'html', timings, reuse
    }, route)
    if (access) access.trace = traced
  }
  // Record before aborting even if application code never settles. A late
  // resolution cannot overwrite the response status that the visitor got.
  function stopped(status) {
    if (traced && res.headersSent && !res.writableFinished) {
      if (!traced.interrupted) app.log.interrupted(traced)
      return
    }
    if (traced || res.headersSent) return
    const elapsed = performance.now() - phaseStart
    if (phase === 'import') moduleMs ??= elapsed
    else if (phase === 'render') renderMs ??= elapsed
    else if (phase !== 'compression') loadMs ??= elapsed
    record(status, phase)
  }
  observation.stopped = stopped
  if (route.kind === 'page' && !['GET','HEAD'].includes(req.method) &&
      !(route.browser.action && req.method === 'POST')) {
    reuse = {decision:'none',reason:'method not allowed'}
    record(405)
    return methodError(req,res,route.browser.action ? ['GET','HEAD','POST'] : ['GET','HEAD'])
  }
  manifest.memory?.begin()
  try {
    const beforeImport = performance.now()
    let components = app.loadModules(route)
    let incoming
    // Skip Promise.all for warm API reads and uncached pages. Cold imports
    // still overlap body collection and every request has its own signal.
    const freshRead = (route.kind === 'api' || (!route.seconds && !route.stream)) &&
      (req.method === 'GET' || req.method === 'HEAD')
    if (freshRead && Array.isArray(components)) {
      incoming = toRequest(req, signal, app.origin, route)
    } else {
      [components, incoming] = await Promise.all([
        components, receiveRequest(req, signal, app.origin, route, observation.bodyBytes)
      ])
    }
    let request = incoming
    signal.throwIfAborted()
    moduleMs = performance.now() - beforeImport
    const page = components.at(-1)
    if (route.kind === 'api') {
      phase = 'API handler'
      const allowed = apiMethods(page)
      if (!allowed.includes(req.method)) {
        reuse = {decision:'none',reason:'method not allowed'}
        record(405)
        return methodError(req, res, allowed)
      }
      if (req.method === 'OPTIONS' && !page.OPTIONS) {
        res.setHeader('Allow', allowed.join(', '))
        record(204)
        res.writeHead(204).end()
        return
      }
      const handler = page[req.method] ?? page.GET
      const before = phaseStart = performance.now()
      let result
      try { result = await handler(request, access ? { params, requestId:access.requestId } : { params }) }
      catch(error) {
        if (!(error instanceof Response)) throw error
        result = error
      }
      if (signal.aborted) {
        if (result instanceof Response) result.body?.cancel().catch(() => {})
        return
      }
      loadMs = performance.now() - before
      if (!(result instanceof Response)) throw new TypeError('Expected a Response.')
      phase = 'API response'
      return await webResponse(req, res, result, record, observation.progress)
    }
    const wantsJSON = navigation(req)
    let submission
    if (req.method === 'POST') {
      phase = 'action()'
      phaseStart = performance.now()
      const result = await runAction(page.action, incoming.request, params, app.actionCache, wantsJSON, incoming.bytes,
        route.browser.multipart && multipartFields, access?.requestId)
      loadMs = performance.now() - phaseStart
      signal.throwIfAborted()
      reuse = { decision:'none', reason:'form submission' }
      if (!result.request) {
        outgoing(res, result.headers)
        res.setHeader('Cache-Control', 'private, no-store')
        record(303)
        res.writeHead(303).end()
        return
      }
      submission = result
      request = result.request
    }
    const status = submission?.feedback ? 422 : 200
    if (wantsJSON && changedBuild(req, manifest)) {
      // The action has run once. Leave the fresh loader for the document GET.
      if (submission) outgoing(res, submission.headers)
      res.setHeader('Cache-Control', 'private, no-store')
      record(status)
      return json(req, res, status, documentFallback(submission?.actionData))
    }
    const nonce = route.stream && !route.seconds && !wantsJSON ? randomBytes(18).toString('base64') : undefined
    let dataJSON = 'null', ownData, entry, deferred
    if (route.loader) {
      phase = 'load()'
      const before = phaseStart = performance.now()
      const load = async (workSignal, shared) => {
        const headers = submission?.headers ?? new Headers()
        const loaderRequest = shared ? new Request(request.url, { signal: workSignal }) :
          route.seconds && !submission ? new Request(request.url, request) : request
        const context = { params, request: loaderRequest, headers }
        if (nonce) context.nonce = nonce
        if (access && !shared) context.requestId = access.requestId
        const data = await page.load(context)
        phase = 'data validation'
        if (route.stream) {
          deferred = deferredLoader(data, workSignal, route.seconds)
          if (deferred) {
            ownData = deferred.data
            return { json:wantsJSON ? await deferred.ready : 'null', headers }
          }
        }
        // A coalesced read must give every observer its own object graph.
        const encoded = encodeLoader(data, !shared && !wantsJSON, isProxy)
        ownData = encoded.data
        return { json:encoded.json, headers }
      }
      const result = freshRead ? await load(signal, false)
        : await app.cache.read(route.id + ' ' + request.url, submission ? null : route.seconds, request, load)
      signal.throwIfAborted()
      loadMs = (loadMs ?? 0) + performance.now() - before
      dataJSON = result.json
      if (!manifest.dev && !changes) entry = result.entry
      reuse = freshRead ? { decision:'fresh', reason:'no shared policy' } :
        { decision: result.decision, reason: result.reason, expiresIn: result.expiresIn }
      outgoing(res, result.headers)
    } else if (submission) outgoing(res, submission.headers)
    // Browser history may remember scroll. A shared proxy must never remember
    // arbitrary page snapshots. Even an opted-in policy stores loader data only.
    res.setHeader('Cache-Control', 'private, no-store')
    let dataBytes = route.loader ? entry?.bytes ?? Buffer.byteLength(dataJSON) : 0
    const feedback = submission?.feedback
    // Only immutable build metadata and asset tags are reusable. In dev
    // the edit id can change independently of the current route.
    let template = app.templates.get(route.id)
    if (!template) {
      template = preparePage(manifest, route, { errorRoute: app.special.get('error')?.browser, edit: changes?.id })
      if (!changes) app.templates.set(route.id, template)
    }
    const suffix = (route.browser.multipart ? ',"maxBodyBytes":' + observation.bodyBytes : '') +
      (deferred ? ',"deferred":' + deferred.keys : '') + (feedback ? ',"actionData":' + feedback + '}' : '}')
    const snapshot = deferred && !wantsJSON ? async () => {
      const json = await deferred.ready
      dataBytes = Buffer.byteLength(json)
      return template.prefix + json + suffix
    } : (wantsJSON || (route.js.length && !route.browser.islands)) && template.prefix + dataJSON + suffix
    let text = snapshot
    if (!wantsJSON) {
      phase = 'render'
      const before = phaseStart = performance.now()
      const data = ownData === undefined ? JSON.parse(dataJSON) : ownData
      const actionData = submission?.actionData
      if (route.stream) {
        const body = await streamPage(pageTree(components, data, actionData), template.start, snapshot, nonce, signal)
        renderMs = performance.now() - before
        if (signal.aborted || res.destroyed || res.writableEnded) return body.cancel().catch(() => {})
        const vary = res.getHeader('Vary')
        res.setHeader('Vary', vary ? 'Accept, ' + vary : 'Accept')
        const response = new Response(body, { status, headers:{ 'Content-Type':'text/html; charset=utf-8' } })
        let bodyBytes = 0
        await webResponse(req, res, response, record, size => {
          bodyBytes += size
          observation.progress()
        })
        if (traced && !res.destroyed && !signal.aborted)
          app.log.complete(traced, { bodyBytes, decodedBytes:bodyBytes, encoding:'identity', dataBytes, streamed:true })
        return
      }
      const view = route.browser.islands && renderWidgets(components,data,actionData,route.browser.islands,renderToString)
      const markup = view ? view.markup : renderToString(pageTree(components,data,actionData))
      text = template.document(markup, view ? view.state : snapshot)
      renderMs = performance.now() - before
    }
    phase = 'compression'
    phaseStart = performance.now()
    const body = prepareBody(req, text, { cache: app.cache, entry: wantsJSON ? entry : undefined, compress })
    const encoded = body instanceof Promise ? await body : body
    if (signal.aborted || res.destroyed || res.writableEnded) return
    const encodingMs = encoded.encoding === 'gzip' ? roundMs(performance.now() - phaseStart) : undefined
    record(status)
    traced.reply = sendBody(req, res, status, encoded, wantsJSON) ?? {}
    traced.reply.dataBytes = dataBytes
    if (encodingMs !== undefined) {
      traced.timings.encode = encodingMs
      traced.reply.reusedGzip = !!encoded.reused
    }
  } catch (error) {
    if (signal.aborted || res.destroyed) return
    if (traced && res.headersSent) {
      if (access) access.failed = true
      if (!traced.interrupted) app.log.interrupted(traced)
      if (!res.destroyed) res.destroy()
      return
    }
    const status = error instanceof Response ? error.status : 500
    if (!req.complete) res.shouldKeepAlive = false
    if (error instanceof Response) {
      if (route.kind === 'api') {
        stopped(status)
        return await webResponse(req, res, error, record, observation.progress)
      }
      outgoing(res, error.headers)
      if (status >= 300 && status < 400 && error.headers.has('location')) {
        record(status)
        res.statusCode = status
        res.setHeader('Cache-Control', 'no-store')
        return res.end()
      }
    }
    let hint, issues
    if (status >= 500) {
      const help = failureDetails[phase].hint
      // Never pass terminal diagnostics to a response, trace or refresh event.
      hint = `${phase} failed in ${route.file}. ${help}`
      const failure = manifest.dev && !(error instanceof Response)
        ? devFailure(error, route.file, phase, manifest.memory?.locate, debug) : undefined
      const terminal = failure?.terminal
      if (failure && route.kind === 'page') issues = [failure.issue]
      const advice = terminal && phase === 'data validation' ? '\n  ' + help : ''
      console.error(`Bless · ${terminal ?? hint}${advice}`)
      if (terminal) hint += ' Check the dev terminal for details.'
    }
    stopped(status)
    if (route.kind === 'page') return await pageFailure(app, req, res, status, changes, manifest.dev ? hint : undefined, issues)
    return problem(req, res, status, manifest.dev ? hint : undefined, manifest.dev ? changes?.id : undefined)
  } finally { manifest.memory?.end() }
}
