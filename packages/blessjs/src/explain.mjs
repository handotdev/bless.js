import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, basename } from 'node:path'
import { gzipSync } from 'node:zlib'
import { pageTarget, readBuild } from './manifest.mjs'
import { pathname, router } from './match.mjs'
import { section } from './nav-index.mjs'
import { inspectTrace } from './trace.mjs'
import { packaged, lastObservation } from './standalone/inspect.mjs'

const bytes = n => n >= 1024 ? (n / 1024).toFixed(1) + ' KiB' : n + ' B'
const ms = n => n == null ? '-' : n.toFixed(3) + ' ms'
const sum = (entries, key) => entries.reduce((total, e) => total + e[key], 0)

function selectedDirectory(root) {
  const out = join(root, '.bless')
  const prod = join(out, 'build'), dev = join(out, 'dev')
  const marker = join(out, 'current')
  if (!existsSync(join(dev, 'manifest.json'))) return prod
  if (!existsSync(join(prod, 'manifest.json'))) return dev
  if (existsSync(marker) && readFileSync(marker, 'utf8') === 'dev' &&
      statSync(marker).mtimeMs >= statSync(join(prod, 'manifest.json')).mtimeMs) return dev
  return prod
}

export function describe(root, target) {
  const path = pathname(target)
  if (!path) throw new Error('Pass a local absolute path such as /records/blue-hour. No request was made.')
  const directory = selectedDirectory(root)
  const build = readBuild(directory)
  const executable = packaged(directory,build)
  const files = new Map(build.assets.map(asset => [asset.path, asset]))
  const asset = files.get(path)
  if (asset) return { build: {
    ...(executable && {executable}),
    id:build.id, mode:build.dev ? 'development' : 'production',
    kind:asset.kind, route:asset.path, file:asset.file, layouts:[],
    precedence:'Static file before dynamic routes', serverOnly:[], loader:false,
    asset:{ type:asset.type, bytes:asset.bytes, wireBytesWithGzip:asset.compressed ? asset.gzip : asset.bytes },
    cache:{ seconds:null, source:asset.kind === 'public' ? 'public/' : 'fingerprinted build output', policy:asset.cache, invalidation:null }
  }, observed:null }
  const found = router(build.routes)(path)
  if (!found) {
    const hint = build.dev
      ? 'The dev server detects new routes automatically. Retry after it updates.'
      : 'Use npm run build to include new routes in the production build.'
    throw new Error('No page or API matches this path. Check app/ for a matching page.tsx or route.ts. ' + hint)
  }
  const { route } = found
  if (route.pending) return { build:{
    id:build.id, mode:'development', route:route.pattern, kind:route.kind, file:route.file, layouts:route.layouts,
    precedence:route.pattern.includes('[') ? 'First match, literals before parameters at each segment' : 'Exact literal wins before parameters',
    pending:true, loader:null, serverOnly:null, browser:null, cache:null
  }, observed:null }
  const chunks = (route.js ?? []).map(path => {
    const asset = files.get(path)
    const gzip = asset.gzip ?? gzipSync(readFileSync(join(directory, asset.file)), { level: 6 }).length
    return { url: asset.path, bytes: asset.bytes, gzip, wireWithGzip: asset.compressed ? gzip : asset.bytes, pages: asset.pages }
  })
  const exclusive = chunks.filter(c => c.pages === 1 && c.url !== build.boot)
  const index = files.get(build.index)
  const deferred = (build.sections ?? []).map(({prefix,url})=>{
    const entry = files.get(url)
    return { prefix, url, bytes:entry.bytes, gzip:entry.gzip ?? null,
      wireBytesWithGzip:entry.compressed ? entry.gzip : entry.bytes }
  })
  const entry = build.prerendered?.find(page => page.path === path)
  const canonical = entry && pageTarget(path,build.routing)
  const direct = entry && canonical === target
  const fact = {
    ...(executable && {executable}),
    id: build.id, mode: build.dev ? 'development' : 'production',
    route: route.pattern, kind: route.kind, file: route.file, layouts: route.layouts,
    precedence: route.pattern.includes('[') ? 'First match, literals before parameters at each segment' : 'Exact literal wins before parameters',
    serverOnly: route.serverOnly, loader: !!route.loader, action: !!route.browser?.action,
    ...(entry && { prerender:{ target:canonical, eligible:direct, html:entry.html, json:entry.json } }),
    browser: {
      mode:route.delivery?.mode ?? (route.kind==='api' ? 'none' : chunks.length ? 'full' : 'html'),
      reason:route.delivery?.reason ?? (build.dev && route.kind==='page' ? 'Development includes React Refresh' : null),
      widgets:route.widgets ?? [], maxInitialJsBytes:route.maxInitialJsBytes ?? null,
      chunks, css: route.browser?.css ?? [], gzipBytes: sum(chunks, 'gzip'), wireBytesWithGzip: sum(chunks, 'wireWithGzip'),
      pageOnlyGzipBytes: sum(exclusive, 'gzip'), contributors: route.contributors ?? [],
      change: route.change ?? null,
      index: chunks.length && !route.browser?.islands && index ? { url:index.path, bytes:index.bytes, gzip:index.gzip ?? null,
        wireBytesWithGzip:index.compressed ? index.gzip : index.bytes,
        deferred:{ count:deferred.length, wireBytesWithGzip:sum(deferred,'wireBytesWithGzip'),
          forPath:deferred.find(row=>row.prefix===section(path)) ?? null } } : null
    },
    cache: {
      seconds: route.seconds ?? null, source: route.file,
      policy: direct ? 'Built HTML and navigation data for anonymous reads. Private requests render fresh.' :
        route.seconds ? 'Public loader data by route and full URL. Cookie, authorization, range, custom or no-cache requests and response headers bypass.' :
        route.kind === 'api' ? 'Handler controls its response. No shared loader data.' :
          route.loader ? 'Fresh loader on every request by default.' : 'No loader data.',
      invalidation: direct ? 'Rebuild and start the new release.' : route.seconds ? 'Expiry, invalidate(), rebuild or process restart.' : null
    }
  }
  const trace = lastObservation(directory,executable,route.id) ?? inspectTrace(directory, build.id, target)
  return { build: fact, observed: trace?.route === route.id ? trace : null }
}

export function formatExplanation({ build: b, observed: t }) {
  const lines = [`✦ Bless  ${b.route}     ${b.mode} · ${b.id.slice(0, 8)}`,
    '', 'BUILD', `  ${b.file}  ·  ${b.precedence}`]
  if (b.executable) {
    const f=b.executable, s=f.sizes
    lines.push('',`STANDALONE  ·  ${f.output} · ${f.target} · ${bytes(f.bytes)}`,
      `  Runtime  Blood ${f.blood} + ${f.js} + SQLite ${f.sqlite} · ${bytes(f.hostBytes)} native`,
      ...(f.curl ? [`  Fetch    curl ${f.curl} + Mbed TLS ${f.mbedtls}`] : []),
      `  Private  ${bytes(s.server)} bundled server JS · ${bytes(s.routes)} route table`,
      `  Public   ${bytes(s.assets)} raw assets · ${bytes(s.compressed)} extra gzip copies`,
      `  Largest  Estimated server contributions across all routes before packaging`,
      ...f.largest.map(item=>`           ${bytes(item.bytes)}  ${item.path}`),
      '  Report   .bless/build/standalone.json · full inventory and checksum','')
  }
  if (b.asset) return [...lines,
    `  File     ${b.asset.type} · ${bytes(b.asset.bytes)} · ${bytes(b.asset.wireBytesWithGzip)} with gzip accepted`,
    `  Policy   ${b.cache.policy}`, '',
    'STATIC FILE  ·  No React loader or renderer trace. No request was sent.'
  ].join('\n')
  if (b.layouts.length) lines.push(`  Layouts  ${b.layouts.join(' → ')}`)
  if (b.pending) return [...lines,'','UNCOMPILED  ·  Visit this route in dev or run bless build. No request was sent.'].join('\n')
  if (b.prerender) {
    const { target, eligible, html, json } = b.prerender
    lines.push(eligible ? `  Delivery Prerendered · ${bytes(html.bytes)} HTML · ${bytes(json.bytes)} navigation JSON` :
      '  Delivery Only the canonical URL is prerendered · ' + target)
  }
  if (b.loader || b.action || b.serverOnly.length)
    lines.push('  Server   ' + [...(b.loader ? ['load()'] : []), ...(b.action ? ['action() · POST'] : []), ...b.serverOnly].join('  '))
  const browser = b.browser
  if (b.kind === 'page' && !browser.chunks.length)
    lines.push(`  Initial  HTML only · 0 B JS · ${browser.css.length} CSS`)
  if (browser.mode === 'islands')
    lines.push('  Hydrate  ' + browser.widgets.join(' · ') + ' only')
  else if (browser.mode === 'full' && browser.reason) lines.push('  Hydrate  Full page · ' + browser.reason)
  if (browser.maxInitialJsBytes != null)
    lines.push(`  Budget   ${browser.wireBytesWithGzip} / ${browser.maxInitialJsBytes} B initial JS with gzip accepted`)
  if (browser.chunks.length) {
    lines.push(`  Initial  ${bytes(browser.gzipBytes)} JS gzip · ${bytes(browser.pageOnlyGzipBytes)} page-only · ${browser.css.length} CSS`)
    let row = '  Chunks  '
    for (const chunk of browser.chunks) {
      const label = ` ${basename(chunk.url)} ${bytes(chunk.gzip)}`
      if (row.length + label.length > 92) { lines.push(row); row = '          ' }
      row += label
    }
    lines.push(row)
    const largest = browser.contributors[0]
    if (largest) lines.push(`  Largest  ${largest.file} · ${bytes(largest.bytes)} before gzip (excludes framework)`)
    const { index, change } = browser
    if (index) lines.push(`  Routes   ${bytes(index.wireBytesWithGzip)} index with gzip accepted · separate from JS`)
    if (index?.deferred.count) {
      const { count, wireBytesWithGzip, forPath } = index.deferred
      const hint = forPath ? `${bytes(forPath.wireBytesWithGzip)} on intent for /${forPath.prefix}` : 'none needed for this path'
      lines.push(`  Deferred ${bytes(wireBytesWithGzip)} in ${count} section${count===1?'':'s'} · ${hint}`)
    }
    if (change) {
      const amount = change.gzipDeltaBytes
      const input = change.largestIncrease
      lines.push(`  Change   ${amount>0?'+':'−'}${bytes(Math.abs(amount))} JS gzip since ${change.from.slice(0,8)}`)
      if (input) lines.push(`  Grew     +${bytes(input.growth)} before gzip · ${input.chain.length ? input.chain.join(' → ') : input.file}`)
    }
  }
  lines.push(`  Policy   ${b.cache.seconds ? 'Public data for ' + b.cache.seconds + 's · full URL · change cache in ' + b.file : b.cache.policy}`)
  if (b.cache.seconds) lines.push('           Cookies, unusual headers and loader response headers bypass sharing.')
  lines.push('')
  if (!t && b.executable) lines.push('NO MATCHING TRACE  ·  No request was sent.',
    `  Start with BLESS_TRACE_FILE=.bless/standalone.jsonl ./${b.executable.output} and visit the route.`)
  else if (!t) lines.push('NO MATCHING TRACE  ·  No request was sent. Visit this path locally, then inspect it again.')
  else {
    const m = t.timings
    if (m.compilation != null) lines.push(`FIRST USE  ${ms(m.compilation)} compiling in dev · included in handler`)
    lines.push(`LAST REQUEST${t.scope ? ' FOR THIS ROUTE PATTERN' : ''}  ${t.at} · ${t.engine} · ${t.method ? t.method+' ' : ''}${t.kind} ${t.status}${t.stoppedAt ? ' during '+t.stoppedAt : ''}${t.interrupted?' · stream interrupted':''}`,
      `  Data     ${t.reuse.decision} · ${t.reuse.reason}${t.reuse.expiresIn ? ' · ' + t.reuse.expiresIn + 's TTL at response' : ''}`,
      ...(t.reply ? [`  Reply    ${bytes(t.reply.bodyBytes)} body (${t.reply.encoding}) · ${bytes(t.reply.decodedBytes)} decoded · ${bytes(t.reply.dataBytes)} public JSON`] : []),
      `  Route    ${ms(m.routing)}   Ingress  ${ms(m.ingress)}   Handler  ${ms(m.handler)}`,
      `  Setup    ${ms(m.modules)}   Load     ${ms(m.load)}   Render   ${ms(m.render)}`,
      ...(m.encode != null ? [`  Gzip     ${ms(m.encode)} after handler · ${t.reply?.reusedGzip ? 'reused public bytes' : 'compressed this response'}`] : []),
      '  Handler includes setup, load or cache wait, and render. Do not add the rows.',
      t.engine === 'standalone' ? '  Ingress includes queue time. Timings end before the response is sent. - means unavailable.' :
      t.engine === 'blood' ? '  Ingress ends at Node. Return transfer is unmeasured. - means unavailable.' :
        '  Routing is inside the Node handler. No private hop. - means unavailable.')
  }
  return lines.join('\n')
}

export function explain(root, target, asJSON) {
  const result = describe(root, target)
  console.log(asJSON ? JSON.stringify(result, null, 2) : formatExplanation(result))
}
