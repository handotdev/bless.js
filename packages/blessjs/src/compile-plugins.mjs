import { readFileSync } from 'node:fs'
import { dirname, extname, relative, resolve, sep } from 'node:path'
import { isBuiltin } from 'node:module'
import { transform as transformCSS } from 'lightningcss'
import { checkBrowserGlobals, loadTraversal, parsePage, splitPage } from './split.mjs'
import { possibleWidget, staticView } from './static-view.mjs'
import { viewReason } from './delivery.mjs'
import { contentPlan, widgetPlan } from './widget-plan.mjs'
import { hash } from './routes.mjs'

// Apply the same convention to imports, their resolved targets and public
// assets. An explicit .server directory is private. A /server URL is legal.
export function serverOnly(path) {
  const suffix = path.search(/[?#]/)
  const file = suffix < 0 ? path : path.slice(0, suffix)
  if (/\.server(?:\/|$)|(?:^|\/)route\.ts$/i.test(file) ||
    /\.env(?:\.[^/]+)?$|\.(?:key|pem|p12|pfx)$|(?:^|\/)id_(?:rsa|dsa|ecdsa|ed25519)$/i.test(file)) return true
  // A literal server.svg is a normal asset. Keep *.server.svg private, and
  // reserve bare server imports, code and data files such as server.json.
  return /(?:^|[./])server(?:\.[^/]+)?$/i.test(file) &&
    !/(?:^|\/)server\.(?:svg|png|jpe?g|webp|avif|gif|ico|woff2?|ttf|otf|mp3|mp4|pdf|(?:module\.)?css)$/i.test(file)
}
const application = path => !path.includes('/node_modules/')
const local = (root, path) => path.startsWith(root + sep) && !path.includes('/node_modules/')
const codeFile = /\.[cm]?[jt]sx?$/

function importError(root, args, parents, target) {
  const chain = [target]
  let at = args.importer
  const visited = new Set()
  while (at && !visited.has(at)) {
    visited.add(at)
    chain.unshift(relative(root, at))
    const stem = at.replace(/\.[cm]?[jt]sx?$/, '')
    at = parents.get(at) ?? parents.get(stem) ?? (stem.endsWith('/index') ? parents.get(dirname(stem)) : null)
  }
  const text = `Server-only dependency reached browser code. ${chain.join(' → ')}. Move the import and its use into load(), action() or an API route. Pass the result through data.`
  return { errors: [{ text }] }
}

// Registers named top-level components without changing their identity or
// wrapping functions. The signature is conservative when hook order changes.
export function refreshSource(code, file, epoch = 0, ast = parsePage(code, file)) {
  function register(id, fn) {
    if (!id || !/^[A-Z]/.test(id.name) || !fn) return
    const signature = [...code.slice(fn.start, fn.end).matchAll(/\b(use[A-Z]\w*)\s*\(/g)].map(m => m[1]).join(',')
    const key = hash(file) + ':' + id.name
    code += `\n;globalThis.__blessRefresh?.register(${id.name},${JSON.stringify(key)},${JSON.stringify(signature)},${epoch});`
  }
  for (const statement of ast.program.body) {
    const decl = statement.declaration ?? statement
    if (decl.type === 'FunctionDeclaration' || decl.type === 'ClassDeclaration') register(decl.id, decl)
    if (decl.type === 'VariableDeclaration') for (const item of decl.declarations)
      if (item.id.type === 'Identifier' && ['ArrowFunctionExpression', 'FunctionExpression', 'CallExpression'].includes(item.init?.type))
        register(item.id, item.init)
  }
  return code
}

function analyzePage(original, file, dev, views) {
  const ast = parsePage(original, file)
  const split = splitPage(original, file, ast)
  const loader = split.exports.includes('load')
  const action = split.exports.includes('action')
  const multipart = split.exports.includes('multipart')
  const stream = split.exports.includes('stream')
  const server = { loader, action, multipart, stream, seconds:split.seconds, prerender:split.prerender, omitRequest:split.omitRequest }
  const policy = { ...server, html:false }
  if (stream) return { contents:split.code, policy }
  if (!dev) {
    // Only analyze what survives the server split. Never reintroduce a
    // loader import, its helpers, or an action in the second browser entry.
    // Routes often have different loaders and the same remaining view.
    // Share only syntactic proofs. Resolve the actual imports for every file.
    const prior = views?.get(split.code)
    if (prior && prior.loader === loader && prior.action === action)
      return { contents:split.code, policy:{ ...prior, ...server } }
    const client = split.code === original ? ast : parsePage(split.code, file)
    policy.html = staticView(client, false, policy)
    if (!policy.html && /<[A-Z]/.test(split.code)) {
      policy.content = contentPlan(client,policy)
      if (policy.content?.imports.size === 0) policy.html = true
      else policy.widgets = widgetPlan(client,split.code,policy)
    }
    if (!policy.html && !policy.widgets) policy.reason = viewReason(client)
    views?.set(split.code,policy)
  }
  return { contents:split.code, policy, ast:dev && original === split.code ? ast : undefined }
}

// esbuild requires all entry points up front. Reuse the split code in
// onLoad so this costs one read and one analysis per production page.
export function preparePages(root, routes, runtime) {
  const pages = new Map(), entries = new Map(), sources = new Map()
  const deferred = new Map(), views = new Map()
  let forms = false, streams = false, uploads = false
  for (const route of routes) {
    if (route.kind !== 'page') continue
    const file = route.file
    const original = readFileSync(resolve(root,file), 'utf8')
    // Only forms and possible extra entry points need decisions before
    // esbuild starts. All other pages still go through the complete split
    // and graph checks in onLoad, in parallel with the server build. A
    // quoted or escaped export name must never drop action support.
    if (!/action|stream|\\/.test(original) && !possibleWidget(original)) {
      deferred.set(file,original)
      continue
    }
    let result
    try { result = analyzePage(original,file,false,views) }
    catch (error) {
      if (error.code !== 'BABEL_PARSER_SYNTAX_ERROR' || !error.loc) throw error
      const { line, column } = error.loc
      throw new Error(`${file}:${line}:${column+1} - ${error.message.replace(/ \(\d+:\d+\)$/, '')}`)
    }
    pages.set(file,result)
    forms ||= result.policy.action
    uploads ||= result.policy.multipart
    streams ||= result.policy.stream
    const widgets = result.policy.widgets
    if (!widgets || route.special) continue
    entries.set(route.id, {
      contents:`import { hydrate as __vesselHydrate } from ${JSON.stringify(runtime)};\n${widgets.body}\n;__vesselHydrate([${widgets.order.join(',')}]);`,
      loader:'tsx', resolveDir:dirname(resolve(root,file))
    })
  }
  return { pages, forms, streams, uploads, entries, sources, deferred, views }
}

export function clientBoundary(root, pageFiles, dev, policies, history, layoutFiles, prepared, transformed) {
  const parents = new Map()
  const seen = new Set()
  return { name: 'bless-browser', setup(build) {
    build.onStart(() => {
      parents.clear()
      seen.clear()
      // Warm scope analysis alongside the dev bootstrap so the first edit
      // that adds a loader or reads build flags never pays the import cost.
      if (dev) loadTraversal()
    })
    if (dev) build.onEnd(() => {
      for (const path of transformed.keys()) if (!seen.has(path)) transformed.delete(path)
    })
    if (prepared?.entries.size) {
      build.onResolve({filter:/^vessel-widget:/}, args => {
        const id = args.path.slice('vessel-widget:'.length)
        if (args.kind === 'entry-point' && prepared.entries.has(id)) return {namespace:'vessel-widget',path:id}
      })
      build.onLoad({namespace:'vessel-widget',filter:/.*/}, ({path}) => prepared.entries.get(path))
    }
    build.onResolve({ filter: /.*/ }, async args => {
      if (args.pluginData?.blessResolving || !args.importer || args.namespace !== 'file') return
      const name = args.path
      if ((isBuiltin(name) || name === 'blessjs/server' || serverOnly(name)) && application(args.importer))
        return importError(root, args, parents, name)
      if (!application(args.importer) || !codeFile.test(args.importer) || name.startsWith('bless-style:')) return
      if (['react','react-dom','react/jsx-runtime','react/jsx-dev-runtime','blessjs'].includes(name)) return
      // Keep esbuild's resolver on its native path for ordinary relative imports.
      // Only the diagnostic needs a parent pointer. onLoad still guards the
      // actual resolved file, including a symlink or a TS path substitution.
      if (name.startsWith('./') || name.startsWith('../')) {
        const path = resolve(args.resolveDir, name)
        if (!parents.has(path)) parents.set(path, args.importer)
        return
      }
      const result = await build.resolve(name, { kind: args.kind, importer: args.importer, resolveDir: args.resolveDir,
        namespace: args.namespace, pluginData: { blessResolving: true } })
      if (result.errors.length) return { errors: [{ text: `Cannot resolve "${name}" from ${relative(root, args.importer)}. Check the path or install the dependency in this project.` }] }
      if (serverOnly(relative(root, result.path))) return importError(root, args, parents, relative(root, result.path))
      if (!parents.has(result.path)) parents.set(result.path, args.importer)
      return { path: result.path, external: result.external, sideEffects: result.sideEffects, namespace: result.namespace, suffix: result.suffix }
    })
    build.onLoad({ filter: /.*/, namespace:'file' }, ({ path }) => {
      // Check the final physical path, including symlinks, workspace packages
      // and imports reached through a shared module outside the app directory.
      const file = relative(root, path)
      if (serverOnly(file)) throw new Error(`${file} belongs on the server. Import it only from load(), action() or a route.ts handler.`)
      if (!application(path) || !codeFile.test(path)) return
      const planned = prepared?.pages.get(file)
      const original = planned?.contents ?? prepared?.deferred.get(file) ?? readFileSync(path, 'utf8')
      if (dev) seen.add(path)
      // Recompiling a shared view should not require parsing every page again.
      // Compare actual contents, not timestamp granularity or file size.
      const prior = transformed.get(path)
      if (prior?.original === original && prior.epoch === history?.epoch && !!prior.policy === pageFiles.has(file)) {
        if (prior.policy) policies.set(file, prior.policy)
        return prior.result
      }
      let contents = original, ast, policy
      try {
        if (pageFiles.has(file)) {
          const page = planned ?? analyzePage(original,file,dev,prepared?.views)
          contents = page.contents
          ast = page.ast
          policy = page.policy
        } else if (!dev && layoutFiles.has(file)) {
          ast = parsePage(original,file)
          const html = staticView(ast,true)
          const content = !html && /<[A-Z]/.test(original) ? contentPlan(ast,{},true) : undefined
          policy = { html, content, reason:html ? undefined : viewReason(ast,true) }
        } else if (prepared && local(root,path) && /\.[jt]sx$/.test(file)) prepared.sources.set(file,original)
        checkBrowserGlobals(contents, file)
        if (dev && local(root, path) && /\.[jt]sx$/.test(file)) contents = refreshSource(contents, file, history.epoch, contents === original ? ast : undefined)
      } catch (error) {
        // Give esbuild the app location instead of the parser's own throw site.
        if (error.code !== 'BABEL_PARSER_SYNTAX_ERROR' || !error.loc) throw error
        const { line, column, index } = error.loc
        const text = error.message.replace(/ \(\d+:\d+\)$/, '')
        // Provide the same local diagnostic context as esbuild. Only a
        // projection of syntax tokens can be sent to the dev overlay.
        const start = index - column
        const lineText = dev ? contents.slice(start, start + 181).split(/[\r\n\u2028\u2029]/, 1)[0] : ''
        return { errors: [{ text, location: { file, line, column, lineText } }] }
      }
      const loader = extname(path).slice(1).replace(/^[cm]/,'')
      const result = { contents, loader, resolveDir: dirname(path) }
      // A rejected edit must not leave its loader policy on the prior code.
      if (policy) policies.set(file, policy)
      if (dev) transformed.set(path, { original, result, policy, epoch: history.epoch })
      return result
    })
  } }
}

export function styles(root, browser, sheets) {
  const sheet = new Map()
  return { name: 'bless-styles', setup(build) {
    // The Node graph keeps npm dependencies external. Resolve package CSS
    // through the paired browser graph so both sides use the same package
    // exports, aliases and physical filenames for CSS module class names.
    if (sheets && browser) sheets.resolve = build.resolve
    if (sheets && !browser) build.onResolve({ filter: /\.css([?#].*)?$/ }, async args => {
      if (args.path.startsWith('.') || args.path.startsWith('/')) return
      const { kind, importer, resolveDir } = args
      const result = await sheets.resolve(args.path, { kind, importer, resolveDir, namespace:'file' })
      if (!result.errors.length && (result.external || !result.path.endsWith('.css')))
        throw new Error(`Expected ${args.path} to resolve to a stylesheet.`)
      return result
    })
    build.onResolve({ filter: /^bless-style:/ }, args => ({ path: args.path.slice('bless-style:'.length), namespace: 'bless-style' }))
    build.onLoad({ filter: /.*/, namespace: 'bless-style' }, ({ path }) => ({
      contents: sheet.get(path), loader: 'css', resolveDir: dirname(resolve(root,path)), watchFiles: [resolve(root,path)]
    }))
    build.onLoad({ filter: /\.module\.css$/, namespace: 'file' }, ({ path }) => {
      const { code, exports } = transformCSS({ filename: relative(root, path), code: readFileSync(path), cssModules: true })
      const names = {}
      // Lightning CSS does not promise a stable map order. Emit the same
      // JS and content hashes across rebuilds and different install paths.
      for (const key of Object.keys(exports).sort()) {
        const value = exports[key]
        if (value.composes.some(item => item.type === 'dependency'))
          throw new Error('Cross-file CSS composition is unsupported. Import both CSS modules and combine the classes.')
        names[key] = [value.name, ...value.composes.map(item => item.name)].join(' ')
      }
      const key = relative(root,path)
      if (browser) sheet.set(key, code)
      const css = browser ? `import ${JSON.stringify('bless-style:' + key)};\n` : ''
      return { loader: 'js', contents: css + `export default ${JSON.stringify(names)};`, resolveDir: dirname(path) }
    })
    if (!browser) build.onLoad({ filter: /\.css$/ }, () => ({ loader: 'empty', contents: '' }))
    build.onResolve({ filter: /^\// }, args => {
      if (args.kind === 'url-token' || args.kind === 'import-rule') return { path: args.path, external: true }
    })
  } }
}
