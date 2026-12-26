import {
  constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync,
  readFileSync, renameSync, rmSync, writeFileSync, openSync, closeSync
} from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isProxy } from 'node:util/types'
import { renderToString } from 'react-dom/server'
import { gzipSync } from 'node:zlib'
import { readSlice } from './assets.mjs'
import { buildApp } from './build.mjs'
import { preparePage, problemDetails } from './document.mjs'
import { pageArchive, pageTarget } from './manifest.mjs'
import { serverRouter } from './match.mjs'
import { publicOrigin } from './origin.mjs'
import { hash } from './routes.mjs'
import { prepareRouting, routeRedirect } from './routing-config.mjs'
import { encodeLoader } from './serialize.mjs'
import { pageTree } from './tree.mjs'
import { renderWidgets } from './widget-server.mjs'
import { shutdownScope } from './shutdown.mjs'

const stat = path => lstatSync(path, { throwIfNoEntry: false, bigint: true })

// Keep the ownership record outside dist/. In addition to unrelated files,
// protect edited outputs, links and standalones that replaced a previous file.
function inventory(dir) {
  const files = new Map()
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name)
    const name = relative(dir, path)
    if (!entry.isDirectory() && !entry.isFile()) throw Error(`Move the link or special file at dist/${name} before exporting.`)
    const file = stat(path)
    files.set(name, entry.isDirectory() ? null : `${file.ino}/${file.size}/${file.mtimeNs}`)
  }
  return files
}

function publish(dist, stage, record, force) {
  const previous = stat(dist)
  const saved = stat(record)
  if (saved && !saved.isFile()) throw Error('Expected a regular file at ' + record)
  if (previous && !previous.isDirectory()) throw Error('Move the file or symlink at dist/ before exporting.')
  if (previous && !force) {
    const old = saved ? JSON.parse(readFileSync(record, 'utf8')) : []
    // The original starter exporter recorded names only.
    const owned = Array.isArray(old) ? new Map(old.map(name => [name, undefined])) : new Map(old.files)
    for (const [name, identity] of inventory(dist)) {
      if (!owned.has(name) || (owned.get(name) !== undefined && owned.get(name) !== identity))
        throw Error(`Move dist/${name} outside dist/ before exporting. It is new or has changed since the last export. To replace everything in dist/, use --force.`)
    }
  }
  writeFileSync(stage + '.json', JSON.stringify({ files: [...inventory(stage)] }), { flag: 'wx' })
  if (previous) renameSync(dist, stage + '.old')
  try {
    renameSync(stage, dist)
    try { renameSync(stage + '.json', record) }
    catch (error) { renameSync(dist, stage); throw error }
  } catch (error) {
    if (previous) renameSync(stage + '.old', dist)
    throw error
  }
}

function unsupported(route, reason, fix) {
  throw Error(`Cannot export ${route.pattern} (${reason}). ${fix} Otherwise use npm run build and npm start on a server.`)
}

async function parameters(route, page) {
  const dynamic = route.pattern.includes('[')
  const generate = page.generateStaticParams
  if (route.kind === 'api') {
    if (page.prerender !== true || typeof page.GET !== 'function' ||
        ['HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'].some(method => method in page))
      unsupported(route, 'API handler', 'Export only GET and set export const prerender = true for a public static response.')
  } else if (route.stream) {
    unsupported(route, 'streaming HTML', 'Remove export const stream = true to export a static page.')
  } else if (route.browser?.action || typeof page.action === 'function') {
    unsupported(route, 'server action', 'An action() needs a server to receive POST requests.')
  } else if (page.prerender === false) {
    unsupported(route, 'prerender disabled', 'Only public pages can be exported.')
  }
  if (dynamic && typeof generate !== 'function')
    unsupported(route, 'dynamic route', 'Export generateStaticParams() to list the paths to build.')
  if (route.loader && page.prerender !== true && !generate)
    unsupported(route, 'server loader', 'Set export const prerender = true only if the result can be public.')
  if (generate === undefined) return [{}]
  if (typeof generate !== 'function') throw Error(`${route.file} must export generateStaticParams as a function.`)
  const records = await generate()
  if (!Array.isArray(records) || (!dynamic && records.length !== 1))
    throw Error(`generateStaticParams() in ${route.file} must return an array of parameter records${dynamic ? '' : ' with a single entry'}.`)
  return records
}

// Parameter values are decoded names. Never allow them to change the route
// shape, escape the output directory or create hidden files on the host.
function destination(route, params) {
  if (route.special) return route.special === '404' ? '/404.html' : '/500.html'
  const invalid = detail => { throw Error(`Invalid generateStaticParams() entry in ${route.file}. ${detail}`) }
  if (!params || typeof params !== 'object' || Array.isArray(params) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(params))) invalid('Expected a parameter record.')
  const keys = new Set(Reflect.ownKeys(params))
  const path = route.pattern.split('/').flatMap(part => {
    if (!part.startsWith('[')) return part
    const rest = part.startsWith('[...')
    const key = part.slice(rest ? 4 : 1, -1)
    if (!keys.delete(key)) invalid(`Missing ${key}.`)
    const value = Object.getOwnPropertyDescriptor(params, key).value
    if (rest && (!Array.isArray(value) || !value.length)) invalid(`${key} must be a non-empty string array.`)
    const segments = rest ? [...value] : [value]
    for (const segment of segments) {
      if (typeof segment !== 'string' || !segment || segment.startsWith('.') ||
          /[\x00-\x1f\x7f/\\?#%]/.test(segment) || !segment.isWellFormed())
        invalid(`${key} must contain safe, non-empty path segments.`)
    }
    return segments
  }).join('/')
  if (keys.size) invalid('Unexpected parameter. Return exactly the keys in the route.')
  return path
}

function checkHeaders(path, headers, endpoint) {
  for (const key of headers.keys()) {
    if (endpoint && key === 'content-type') continue
    throw Error(`Cannot export ${path} with response header ${key}. Static files cannot preserve response headers.`)
  }
}

async function render(template, route, modules, path, request, params) {
  const page = modules.at(-1)
  if (route.kind === 'api') {
    const response = await page.GET(request, { params })
    if (!(response instanceof Response) || response.status !== 200)
      throw Error(`Cannot export ${path}. GET must return a public Response with status 200.`)
    checkHeaders(path, response.headers, true)
    return new Uint8Array(await response.arrayBuffer())
  }
  const { markup, state, json } = await publicPage(route, modules, path, request, params)
  return template.document(markup, state ?? (route.js.length && template.prefix + json + '}'))
}

async function publicPage(route, modules, path, request, params) {
  let snapshot = { data: null, json: 'null' }
  if (route.special) {
    const data = problemDetails(route.special === '404' ? 404 : 500)
    snapshot = { data, json: JSON.stringify(data) }
  } else if (route.loader) {
    const headers = new Headers()
    const value = await modules.at(-1).load({ params, request, headers })
    checkHeaders(path, headers, false)
    snapshot = encodeLoader(value, true, isProxy)
  }
  if (route.browser.islands) {
    const { markup, state } = renderWidgets(modules,snapshot.data,undefined,route.browser.islands,renderToString)
    return { markup, state, json:snapshot.json }
  }
  return { markup:renderToString(pageTree(modules, snapshot.data)), json:snapshot.json }
}

// Regular builds opt in one page at a time. Never import arbitrary pages to
// discover their flags. Only the compiler can grant permission to run a loader.
export async function prerenderPages(build, manifest) {
  const shutdown = shutdownScope()
  const scratch = join(build,'prerender.tmp')
  const spool = openSync(scratch,'wx+',0o600)
  try { await shutdown.run(generatePages, build, manifest, spool) }
  finally {
    try {
      closeSync(spool)
      rmSync(scratch)
    } finally { await shutdown.close() }
  }
}

async function generatePages(build, manifest, spool) {
  const origin = publicOrigin(process.env.VESSEL_ORIGIN ?? process.env.BLESS_ORIGIN) ?? 'http://localhost'
  const routing = prepareRouting(manifest.routing)
  const match = serverRouter(manifest.routes)
  const taken = new Set(manifest.assets.map(asset => asset.path))
  const pending = []
  let at = 0
  for (const route of manifest.routes) {
    if (!route.prerender) continue
    if (route.stream || route.browser.action || route.seconds)
      throw Error(`Cannot prerender ${route.file} with streaming, an action or a timed cache. Remove prerender to keep this page dynamic.`)
    const modules = await Promise.all(route.server.map(file => import(pathToFileURL(join(build,file)))))
    const page = modules.at(-1)
    if (page.prerender !== true) throw Error(`Expected export const prerender = true in ${route.file}.`)
    if (route.pattern.includes('[') && typeof page.generateStaticParams !== 'function')
      throw Error(`Cannot prerender ${route.file}. Export generateStaticParams() to list public paths or remove prerender.`)
    const records = await parameters(route,page)
    for (const record of records) {
      const path = destination(route,record)
      const target = pageTarget(path, routing)
      const selected = match(path)
      if (taken.has(path) || selected?.route !== route || routeRedirect(routing, target, path) ||
          path === '/_bless' || path.startsWith('/_bless/') || target.length > 8192)
        throw Error(`Duplicate, shadowed or invalid prerender path ${path} from ${route.file}.`)
      taken.add(path)
      const request = new Request(origin + target)
      const result = await publicPage(route,modules,path,request,selected.params).catch(error => {
        if (error instanceof Response)
          throw Error(`Cannot prerender ${path}. ${route.file} threw an HTTP ${error.status} response. Only public, successful pages can be prerendered.`)
        throw error
      })
      // The build ID covers external data as well as application code. Spool
      // one page at a time until the final ID can go into both representations.
      const body = Buffer.from(JSON.stringify(result))
      writeFileSync(spool,body)
      pending.push({route, path, offset:at, bytes:body.length, digest:hash(body)})
      at += body.length
    }
  }
  if (!pending.length) return
  manifest.id = hash(JSON.stringify([manifest.id, pending.map(p => [p.path,p.digest])]))
  const errorRoute = manifest.routes.find(r => r.special === 'error')?.browser
  // One inode to pin across deploys, regardless of how many paths the app
  // builds. Both readers derive offsets by adding the lengths in order.
  const archive = openSync(join(build,pageArchive),'wx',0o600)
  let size = 0
  function append(text) {
    const raw = Buffer.from(text)
    const bytes = raw.length
    writeFileSync(archive,raw)
    size += bytes
    if (bytes >= 1024 && bytes < 16 * 1024 * 1024) {
      const gzip = gzipSync(raw,{ level:6 })
      if (gzip.length < bytes) {
        writeFileSync(archive,gzip)
        size += gzip.length
        return { bytes, gzip:gzip.length }
      }
    }
    return { bytes }
  }
  try {
    manifest.prerendered = pending.map(({route,path,offset,bytes}) => {
      const { markup, state, json } = JSON.parse(readSlice(spool,offset,bytes))
      const template = preparePage(manifest,route,{errorRoute})
      const navigation = template.prefix + json + '}'
      const html = template.document(markup, state ?? (route.js.length && navigation))
      return { path, route:route.id, html:append(html), json:append(navigation) }
    })
    manifest.prerenderBytes = size
  } finally { closeSync(archive) }
  writeFileSync(join(build,'manifest.json'),JSON.stringify(manifest,null,2) + '\n', {mode:0o600})
}

// Only overlap records within a route. Stop taking work on failure and wait
// for every started render before the staging directory can be removed.
async function renderPaths(records, concurrency, write) {
  if (concurrency === 1 || records.length < 2) {
    for (const params of records) await write(params)
    return
  }
  const count = records.length
  let next = 0, failure
  async function worker() {
    try {
      while (!failure && next < count) await write(records[next++])
    } catch (error) {
      failure ??= { error }
    }
  }
  await Promise.all(Array.from({ length: Math.min(count, concurrency) }, worker))
  if (failure) throw failure.error
}

export async function exportSite(root, options) {
  const shutdown = shutdownScope()
  try { return await shutdown.run(generate, root, options) }
  finally { await shutdown.close() }
}

async function generate(root, { concurrency = 1, force = false } = {}) {
  if (typeof concurrency === 'string' && /^\d+$/.test(concurrency)) concurrency = Number(concurrency)
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 16)
    throw Error('Use --concurrency with a whole number from 1 to 16.')
  root = resolve(root)
  const origin = publicOrigin(process.env.VESSEL_ORIGIN ?? process.env.BLESS_ORIGIN) ?? 'http://localhost'
  let stage, pages = 0, endpoints = 0
  const warnings = []
  try {
    // buildApp publishes the private build and this export together. A failed
    // type check, loader, render or destination check keeps the old pair.
    const result = await buildApp(root, async (build, manifest) => {
      const { routes, assets, routing } = manifest
      if (!routes.some(route => route.pattern === '/' && route.kind === 'page'))
        throw Error('Add app/page.tsx to export a homepage.')
      if (routing?.redirects?.length) warnings.push('Configure redirects on your static host. HTML files cannot issue HTTP redirects.')
      const slash = routing?.trailingSlash
      if (slash && slash !== 'ignore') warnings.push(`Configure trailingSlash "${slash}" on your static host to match the build.`)
      const match = serverRouter(routes)
      const errorRoute = routes.find(route => route.special === 'error')?.browser
      const paths = new Set()
      stage = mkdtempSync(join(dirname(build), 'export-'))
      for (const { kind, file, path } of assets) {
        const client = kind === 'asset' && file.startsWith('client/') && path === '/_bless/' + file.slice(7)
        const asset = kind === 'public' && file === 'public' + path
        if ((!client && !asset) || path.split('/').includes('..')) throw Error('Unexpected asset ' + path)
        paths.add(path)
        const out = join(stage, path)
        mkdirSync(dirname(out), { recursive: true })
        copyFileSync(join(build, file), out, constants.COPYFILE_EXCL)
      }
      for (const route of routes) {
        const modules = await Promise.all(route.server.map(file => import(pathToFileURL(join(build, file)))))
        const records = await parameters(route, modules.at(-1))
        const template = route.kind === 'page' && preparePage(manifest, route, {
          static: true, errorRoute: route.special ? undefined : errorRoute
        })
        await renderPaths(records, concurrency, async params => {
          const path = destination(route, params)
          if (paths.has(path) || (!route.special && match(path)?.route !== route))
            throw Error(`Duplicate or shadowed static path ${path} from ${route.file}.`)
          paths.add(path)
          const directory = route.kind === 'page' && !route.special
          const out = directory ? join(stage, path, 'index.html') : join(stage, path)
          if (stat(out)) throw Error(`A static file conflicts with ${route.file} at ${path}.`)
          const trailing = slash === 'always' && path !== '/' && !/\.[^/]+$/.test(path)
          const url = path.split('/').map(encodeURIComponent).join('/') + (trailing ? '/' : '')
          const request = new Request(origin + url)
          const content = await render(template, route, modules, path, request, params).catch(error => {
            if (error instanceof Response)
              throw Error(`Cannot export ${path}. ${route.file} threw an HTTP ${error.status} response. Only successful public output can be prerendered.`)
            throw error
          })
          mkdirSync(dirname(out), { recursive: true })
          writeFileSync(out, content, { flag: 'wx' })
          if (route.kind === 'api') endpoints++
          else pages++
        })
      }
      return () => publish(join(root, 'dist'), stage, join(dirname(build), 'static-files.json'), force)
    })
    rmSync(stage + '.old', { recursive: true, force: true })
    return { ...result, pages, endpoints, warnings }
  } finally {
    if (stage) {
      rmSync(stage, { recursive: true, force: true })
      rmSync(stage + '.json', { force: true })
    }
  }
}
