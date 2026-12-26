import { existsSync, mkdirSync, readFileSync, writeFileSync, cpSync, renameSync, rmSync, mkdtempSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as esbuild from 'esbuild'
import { readConfig } from './routing-config.mjs'
import { discover, hash } from './routes.mjs'
import { devOutputs, refreshHistory } from './dev-outputs.mjs'
import { outputRoot, readBuild } from './manifest.mjs'
import { compareBuilds, contributorIndex } from './footprint.mjs'
import { partition } from './nav-index.mjs'
import { inventory } from './assets.mjs'
import { clientBoundary, preparePages, serverOnly, styles } from './compile-plugins.mjs'
import { delivery, checkBudgets } from './delivery.mjs'
import { contentVerifier, widgetVerifier } from './widget-plan.mjs'
import { buildModeDefines, omitsGetRequest } from './split.mjs'

const source = dirname(fileURLToPath(import.meta.url))
const clientPrefix = '/_bless/'
const js = file => file.endsWith('.js')
const unique = values => [...new Set(values)]

export function diagnostic(error) {
  if (!error.errors) return error.message
  return error.errors.slice(0, 4).map(({ location, text }) => {
    const at = location ? `${location.file}:${location.line}:${location.column + 1} - ` : ''
    const fix = text.startsWith('Could not resolve') ? '. Check the path or install the dependency in this project.' : ''
    return at + text + fix
  }).join('\n')
}

function typeCheck(root) {
  if (!existsSync(join(root, 'tsconfig.json'))) throw new Error('Add a strict tsconfig.json to your project. See the starter for a working example.')
  const require = createRequire(join(root, 'package.json'))
  let cli
  try {
    // Use the application's installed CLI. The native TypeScript 7 package
    // exports its package metadata but keeps the bin path private.
    const pkg = require.resolve('typescript/package.json')
    cli = resolve(dirname(pkg), require(pkg).bin.tsc)
  } catch {
    throw new Error('TypeScript is missing. Install typescript and React types as development dependencies.')
  }
  const start = performance.now()
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cli, '--noEmit', '--strict', '--pretty', 'false', '-p', 'tsconfig.json'], {
      cwd: root, stdio: ['ignore', 'pipe', 'pipe']
    })
    let output = ''
    const collect = chunk => { if (output.length < 12000) output += chunk }
    child.stdout.on('data', collect)
    child.stderr.on('data', collect)
    child.once('error', reject)
    child.once('close', code => code === 0 ? resolve(Math.round(performance.now() - start)) :
      reject(new Error(`Type check failed. Fix the indicated source and rebuild.\n${output.trim()}`)))
  })
}

function options(root, directory, routes, dev, policies, allRoutes, history, prepared, transformed) {
  const sheets = {}
  const client = dev ? {} : { app: join(source, 'client.mjs') }
  const server = {}
  if (prepared) for (const id of prepared.entries.keys()) client['islands-' + id] = 'vessel-widget:' + id
  // A component may import from another page, even one that hasn't been
  // visited. Its server exports still have to be removed before resolution.
  const layouts = new Set()
  const pages = new Set(allRoutes.filter(r=>r.kind==='page').map(r=>r.file))
  for (const route of routes) {
    server[route.id] = route.file
    if (route.kind === 'page') {
      client[route.id] = route.file
      for (const file of route.layouts) {
        layouts.add(file)
        server['l' + hash(file)] = client['l' + hash(file)] = file
      }
    }
  }
  const base = {
    absWorkingDir: root, write: !dev, bundle: true, metafile: true, splitting: true, format: 'esm',
    // Look up original error coordinates in memory without embedding app source.
    sourcemap: dev ? 'external' : false, sourcesContent: false,
    jsx: 'automatic', jsxDev: dev, logLevel: 'silent', legalComments: 'none',
    entryNames: '[name]-[hash]', chunkNames: 'c-[hash]', assetNames: 'a-[hash]',
    define: buildModeDefines(dev),
    ...(existsSync(join(root, 'tsconfig.json')) ? { tsconfig: join(root, 'tsconfig.json') } : {})
  }
  return [
    {
      ...base, platform: 'browser', target: 'es2022', minify: !dev,
      entryPoints: client, outdir: join(directory, 'client'),
      loader: Object.fromEntries(['.svg','.png','.jpg','.jpeg','.webp','.avif','.woff','.woff2','.ttf','.gif','.ico'].map(ext => [ext, 'file'])),
      define: { ...base.define, __BLESS_DEV__: String(dev), __VESSEL_FORMS__: String(dev || prepared.forms),
        __VESSEL_STREAMS__: String(dev || prepared.streams), __VESSEL_UPLOADS__: String(dev || prepared.uploads) },
      plugins: [clientBoundary(root, pages, dev, policies, history, layouts, prepared, transformed), styles(root, true, sheets)]
    },
    {
      ...base, platform: 'node', target: 'node22', packages: 'external',
      entryPoints: server, outdir: join(directory, 'server'), outExtension: { '.js': '.mjs' },
      plugins: [styles(root, false, sheets)]
    }
  ]
}

function graph(root, metafile) {
  const entries = new Map()
  for (const [file, output] of Object.entries(metafile.outputs)) {
    if (output.entryPoint) entries.set(relative(root, resolve(root, output.entryPoint)), file)
  }
  const closure = (files, dynamic = false) => {
    const reached = new Set(files)
    for (const file of reached) {
      const info = metafile.outputs[file]
      if (!info) continue
      for (const dep of info.imports) if (!dep.external && (dynamic || dep.kind !== 'dynamic-import')) reached.add(dep.path)
    }
    return [...reached]
  }
  const inputs = (files, dynamic = false) => {
    const reached = new Set(files)
    for (const file of reached) {
      const info = metafile.inputs[file]
      if (!info) continue
      for (const dep of info.imports) if (!dep.external && (dynamic || dep.kind !== 'dynamic-import')) reached.add(dep.path)
    }
    return [...reached].filter(path => !path.startsWith('..') && !path.startsWith('bless-style:') && !path.includes('node_modules/'))
  }
  return { entries, closure, inputs }
}

function assemble(root, dir, manifest, dev, policies, browser, node, memory, prior, pending, prepared) {
  const { routing, budget } = readConfig(root)
  const clientGraph = graph(root, browser)
  const serverGraph = graph(root, node)
  const contributors = contributorIndex(browser)
  const boot = clientGraph.entries.get(relative(root, join(source, dev ? 'dev-entry.mjs' : 'client.mjs')))
  const url = file => clientPrefix + basename(file)
  const fromOutput = file => relative(dir, resolve(root, file))
  // Keep client modules in mixed apps for incoming Link navigations. In a
  // wholly static site no browser can initiate one, so don't compress, ship
  // or serve the bootstrap, any generated modules, or the navigation index.
  const html = new Set(), islands = new Map(), plain = new Set()
  const sdk = relative(root,join(source,'index.mjs'))
  if (!dev) {
    const verify = contentVerifier(browser.inputs,prepared.sources)
    for (const [file,policy] of policies) if (verify(file,policy)) plain.add(file)
  }
  const verifyWidgets = !dev && widgetVerifier(browser.inputs,prepared.sources,sdk)
  if (!dev) for (const route of manifest.routes) {
    if (route.kind !== 'page' || !route.layouts.every(file=>plain.has(file))) continue
    const policy = policies.get(route.file)
    if (policy?.stream) continue
    if (plain.has(route.file)) html.add(route.file)
    else if (!route.special && verifyWidgets(route.file,policy?.widgets)) {
      const entry = clientGraph.entries.get('vessel-widget:' + route.id)
      if (entry) islands.set(route.file,entry)
    }
  }
  const needsClient = dev || manifest.routes.some(route => route.kind === 'page' && !html.has(route.file) && !islands.has(route.file))
  let outputs = Object.keys(browser.outputs)
  if (!needsClient || prepared?.entries.size) {
    // Keep exactly the executable graph for direct visits and any incoming
    // soft navigations, including dynamically imported application code.
    const roots = [...islands.values()]
    if (needsClient) {
      roots.push(boot)
      for (const route of manifest.routes) if (route.kind === 'page')
        for (const file of [...route.layouts,route.file]) roots.push(clientGraph.entries.get(file))
    }
    const keep = new Set(clientGraph.closure(roots,true))
    outputs = outputs.filter(file => {
      if (!js(file) || keep.has(file)) return true
      rmSync(join(dir,fromOutput(file)))
      return false
    })
  }
  const assets = outputs.map(file => memory ? memory.asset(url(file), fromOutput(file)) : inventory(url(file), 'asset', fromOutput(file), dir, dev))
  const byURL = new Map(assets.map(asset => [asset.path, asset]))
  const routes = manifest.routes.map(original => {
    if (pending.has(original.file)) return { ...original, pending:true }
    const route = { ...original }
    const files = [...route.layouts, route.file]
    const serverFiles = files.map(name => serverGraph.entries.get(name))
    route.server = serverFiles.map(fromOutput)
    route.serverOnly = serverGraph.inputs(files, true)
    if (route.kind === 'api') {
      // Keep the extra build work bounded. A thenable module can override
      // the result of import(), so its static exports are insufficient.
      const entry = node.outputs[serverFiles.at(-1)]
      if (!dev && entry?.bytes <= 65536 && entry.exports.includes('GET') && !entry.exports.includes('then') &&
          omitsGetRequest(readFileSync(join(dir,route.server.at(-1)), 'utf8')))
        route.omitGetRequest = true
      return route
    }
    const entries = files.map(name => clientGraph.entries.get(name))
    for (const [i, file] of entries.entries()) {
      if (!browser.outputs[file]?.exports.includes('default'))
        throw new Error(`${files[i]} needs a default React component. Add export default function Page() { return <main /> }`)
      if (browser.outputs[file].exports.some(name => ['load','action','multipart','stream','cache','generateStaticParams','prerender'].includes(name)))
        throw new Error(`${files[i]} still exports a server binding to the browser. Declare load, action, cache, prerender and generateStaticParams directly in the page.`)
    }
    const policy = policies.get(route.file)
    if (!policy) throw new Error(`Could not analyze ${route.file}. Keep route files inside app/.`)
    route.loader = policy.loader
    if (route.special && route.loader) throw new Error(`${route.file} receives error data directly. Remove its load function.`)
    if (route.special && policy.action) throw new Error(`${route.file} cannot handle form submissions. Move action() to a page.`)
    if (route.special && policy.stream) throw new Error(`${route.file} cannot stream an error page. Move stream to a page.tsx file.`)
    if (policy.stream) route.stream = true
    if (!dev && policy.omitRequest && !policy.stream && !policy.seconds) route.omitRequest = true
    if (!dev && policy.prerender && !route.special) route.prerender = true
    route.seconds = policy.seconds ?? null
    const island = islands.get(route.file)
    const all = html.has(route.file) ? [] : clientGraph.closure(island ? [island] : [boot, ...entries]).filter(js)
    const used = new Set(clientGraph.inputs(files, true))
    route.serverOnly = route.serverOnly.filter(path => !used.has(path)).sort()
    const css = unique(entries.map(file => browser.outputs[file].cssBundle).filter(Boolean).map(url))
    route.browser = { id: route.id, pattern: route.pattern, modules: needsClient ? entries.map(url) : [], css }
    if (policy.action) route.browser.action = true
    if (policy.multipart) route.browser.multipart = true
    if (island) {
      route.widgets = policy.widgets.order
      route.browser.islands = route.widgets.length
    }
    route.js = all.map(url)
    if (!dev) route.delivery = delivery(route,policies,plain)
    route.contributors = all.length ? contributors(all, files) : []
    if (island) for (const item of route.contributors) if (item.file === 'vessel-widget:' + route.id) {
      item.file = route.file
      item.chain = [route.file]
    }
    return route
  })
  if (budget && !dev) checkBudgets(routes,byURL,budget)
  const users = new Map()
  for (const route of routes) for (const path of route.js ?? []) users.set(path, (users.get(path) ?? 0) + 1)
  for (const [path, count] of users) byURL.get(path).pages = count

  // Pages share the initial layout's styles. Hint only styles that vary by
  // route so a click can download them while the loader is still running.
  const pages = routes.filter(route => route.browser)
  const commonCSS = pages[0]?.browser.css.filter(href => pages.every(route => route.browser.css.includes(href))) ?? []
  const emitIndex = text => {
    const indexName = `routes-${hash(text)}.json`
    const file = 'client/' + indexName
    if (memory) {
      memory.browser.set(file, Buffer.from(text))
      assets.push(memory.asset(url(indexName), file))
    } else {
      writeFileSync(join(dir, file), text)
      assets.push(inventory(url(indexName), 'asset', file, dir, dev))
    }
    return url(indexName)
  }
  const primary = needsClient ? partition([
    ...routes.filter(r => !r.special).map(route => {
      const modules = route.browser?.modules ?? (route.kind === 'page' ? [] : undefined)
      const css = route.browser?.css.filter(href => !commonCSS.includes(href))
      return { pattern: route.pattern, modules, css: css?.length ? css : undefined }
    }),
    ...manifest.publicFiles.map(f => ({ pattern:f.path }))
  ],emitIndex) : []
  const sections = primary.filter(entry=>entry.prefix)
  const index = JSON.stringify(primary)
  const indexURL = needsClient ? emitIndex(index) : null
  const bootstrap = needsClient ? url(boot) : null
  for (const { file, path } of manifest.publicFiles) {
    if (dev) {
      // The public input tree was checked during discovery. Keep its bytes
      // out of the compiler's per-save copying and compression work.
      assets.push(inventory(path, 'public', file, root, true))
      continue
    }
    if (file.endsWith('.bless-gzip')) throw new Error(`Rename ${file}. The .bless-gzip extension is reserved for compressed public files.`)
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    cpSync(join(root, file), join(dir, file))
    assets.push(inventory(path, 'public', file, dir, dev))
  }

  const id = dev ? hash(`${Date.now()}-${performance.now()}`) :
    hash(JSON.stringify([routes.map(r => r.server), bootstrap, index, assets.map(a => [a.path,a.bytes,a.digest]), ...(routing ? [routing] : [])]))
  compareBuilds(prior,routes,byURL)
  const build = { version: 1, footprint:1, id, dev, boot: bootstrap, index:indexURL, sections, routes, assets, routing }
  if (!dev) Object.defineProperty(build, 'browserInputs', { value: Object.keys(browser.inputs) })
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(build, null, dev ? 0 : 2) + '\n', { mode: 0o600 })
  if (memory) Object.defineProperty(build, 'memory', { value: memory })
  return build
}

// The framework bootstrap has no application inputs. Bundle the renderer
// once per dev server, outside the graph rebuilt on every file change.
function shareRuntime() {
  const require = createRequire(import.meta.url)
  const shared = new Map([
    [require.resolve('react'), 'React'],
    [require.resolve('react-dom'), 'ReactDOM'],
    [require.resolve('react-dom/client'), 'ReactDOMClient']
  ])
  return { name: 'bless-dev-runtime', setup(build) {
    // Match physical entry files, not import names. Keep custom resolution
    // and the normal browser boundary checks for everything else.
    build.onLoad({ filter: /[/\\]react(-dom)?[/\\](index|client)\.js$/, namespace: 'file' }, ({ path }) => {
      const name = shared.get(path)
      if (name) return { contents: 'module.exports = globalThis.__blessRefresh.dependencies.' + name }
    })
  } }
}

export function compiler(root, dir, dev = false, prior) {
  let key, contexts, sizes, discovered, runtime, bootstrap
  const materialized = new Map()
  const policies = new Map()
  // Changing the active entry points recreates the esbuild contexts. Keep
  // validated browser transforms local to the compiler across those visits.
  const transformed = new Map()
  const history = dev && refreshHistory()
  const dispose = async () => {
    await Promise.all((contexts || []).map(context => context.dispose()))
    contexts = undefined
  }
  return {
    dispose,
    // If the first edit is broken there is no application graph to serve.
    // Boot only the framework and keep every discovered route pending until
    // a successful build supplies its browser and server entries together.
    fallback() {
      const server = { outputFiles: [], metafile: { inputs: {}, outputs: {} } }
      const memory = devOutputs(root, dir, [runtime, server], sizes, materialized)
      const pending = new Set(discovered.routes.map(route => route.file))
      return assemble(root, dir, discovered, true, policies, runtime.metafile, server.metafile, memory, prior, pending)
    },
    async run(active, rescan = true) {
      if (!dev || rescan || !discovered) {
        const next = discover(root)
        for (const { file } of next.publicFiles) {
          if (serverOnly(file)) throw new Error(`${file} is server-only. Move private files outside public/ before building.`)
        }
        discovered = next
      }
      const manifest = discovered
      // Keep small projects eager. On large trees, register every pattern
      // immediately and compile the home page plus routes used this session.
      const pending = new Set()
      if (dev && active && manifest.routes.length>32) {
        for (const route of manifest.routes.slice(1)) if (!route.special && !active.has(route.file)) pending.add(route.file)
      }
      const selected = pending.size ? manifest.routes.filter(r=>!pending.has(r.file)) : manifest.routes
      // The release linker starts type checking in a separate promise.
      // Yield to the event loop so that it can spawn before synchronous
      // analysis, even on a project with hundreds of widget entries.
      if (!dev) await new Promise(resolve=>setImmediate(resolve))
      const prepared = dev ? null : preparePages(root,selected,join(source,'widget-client.mjs'))
      const next = JSON.stringify([selected,manifest.routes.map(r=>r.file)])
      if (!dev || key !== next || !contexts) {
        await dispose()
        policies.clear()
        const settings = options(root, dir, selected, dev, policies, manifest.routes, history, prepared, transformed)
        if (dev) {
          if (!runtime) bootstrap = {
            ...settings[0], entryPoints: { app: join(source, 'dev-entry.mjs') },
            sourcemap: false, tsconfig: undefined, tsconfigRaw: {}, plugins: []
          }
          settings[0].plugins.push(shareRuntime())
        }
        contexts = await Promise.all(settings.map(option => esbuild.context(option)))
        key = next
      }
      // The app only needs the shared React entry paths during compilation.
      // Build the independent dev bootstrap alongside it, and drain all work
      // before publishing a graph or reporting an error.
      const work = contexts.map(context => context.rebuild())
      if (bootstrap) work.push(esbuild.build(bootstrap))
      const results = await Promise.allSettled(work)
      const failure = results.find(result => result.status === 'rejected')
      // Keep the dev runtime available for the error overlay even when an app entry fails.
      if (bootstrap && results.at(-1).status === 'fulfilled') {
        runtime = results.pop().value
        bootstrap = undefined
      }
      if (failure) throw new Error(diagnostic(failure.reason), { cause: failure.reason })
      if (dev && history.reuses(results[0].value.metafile)) {
        results[0].value = await contexts[0].rebuild()
        history.reset(results[0].value.metafile)
      }
      if (dev) {
        const client = results[0].value
        client.outputFiles.push(...runtime.outputFiles)
        Object.assign(client.metafile.outputs, runtime.metafile.outputs)
        client.metafile.inputs = { ...runtime.metafile.inputs, ...client.metafile.inputs }
      }
      const memory = dev && devOutputs(root, dir, results.map(r => r.value), sizes, materialized)
      sizes = memory?.sizes
      const nextBuild = assemble(root, dir, manifest, dev, policies, results[0].value.metafile, results[1].value.metafile, memory, prior,pending,prepared)
      // Exclude non-enumerable buffers and release the previous graph.
      prior = { ...nextBuild }
      return nextBuild
    }
  }
}

export async function buildApp(root, stageRelease, prepareRelease) {
  const start = performance.now()
  const out = outputRoot(root, 'build')
  const stage = mkdtempSync(join(out, 'stage-'))
  let prior
  try { prior = readBuild(join(out,'build')) } catch { /* A missing or invalid older manifest cannot block a clean build. */ }
  const build = compiler(root, stage, false, prior)
  try {
    const graph = build.run().then(manifest => ({ manifest, bundleMs: Math.round(performance.now() - start) }))
    const types = Promise.resolve().then(() => typeCheck(root))
    // The packaged standalone linker can overlap the type checker. An
    // ordinary build must pass both checks before executing any app code.
    const linked = prepareRelease && graph.then(({manifest}) => prepareRelease(manifest), () => undefined)
    const results = await Promise.allSettled([graph, types, linked])
    const errors = results.slice(0,2).filter(r => r.status === 'rejected').map(r => diagnostic(r.reason))
    if (errors.length) throw new Error(errors.join('\n'))
    const { manifest, bundleMs } = results[0].value
    // Optional targets finish packaging inside the same private build
    // stage. Publish the report and graph only after packaging succeeds.
    if (!stageRelease && manifest.routes.some(route => route.prerender)) {
      const { prerenderPages } = await import('./export.mjs')
      await prerenderPages(stage, manifest)
    }
    const publish = await stageRelease?.(stage, manifest, results[2])
    const previous = stage + '.previous', dest = join(out, 'build')
    if (existsSync(dest)) renameSync(dest, previous)
    try {
      renameSync(stage, dest)
      try { publish?.() } catch (err) { renameSync(dest, stage); throw err }
    } catch (err) {
      if (existsSync(previous)) renameSync(previous, dest)
      throw err
    }
    if (existsSync(previous)) rmSync(previous, { recursive: true, force: true })
    return { manifest, bundleMs, typeMs: results[1].value, totalMs: Math.round(performance.now() - start) }
  } finally {
    await build.dispose()
    rmSync(stage, { recursive: true, force: true })
  }
}
