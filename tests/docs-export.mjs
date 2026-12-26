// Verify the publish directory without running Vessel or requiring the Vercel CLI.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join, relative } from 'node:path'
import { readSession, verifyPublic } from '../tools/verify-benchmarks.mjs'
import { studies } from '../examples/docs/lib/studies.ts'
import { benchmarkPage, chapters, command, quickStart } from '../examples/docs/lib/contents.ts'
import { benchmarkMarkdown, guideMarkdown, guideIndex as expectedGuideIndex } from '../tools/docs-markdown.mjs'
import { releases } from '../examples/docs/lib/releases.server.ts'
import { mime } from '../packages/blessjs/src/assets.mjs'
import { checkAsset, reportFiles } from '../tools/export-docs.mjs'
import { json, root } from './support.mjs'

const config = json(join(root, 'vercel.json'))
assert.equal(config.outputDirectory, 'examples/docs/dist')
const dist = join(root, config.outputDirectory)
const build = join(root, 'examples/docs/.vessel/build')
const manifest = json(join(build, 'manifest.json'))
const paths = ['/', '/example', '/listen', '/changelog', '/benchmarks', ...chapters.map(c => c.path), ...studies.map(s => s.path)]
const navigation = 'application/vnd.vessel+json'
const site = join(root, 'examples/docs')
const sdk = json(join(site, 'node_modules/vessel-react/package.json'))
assert.equal(sdk.version, json(join(site, 'package.json')).dependencies['vessel-react'])
assert.equal(sdk.version, json(join(site, 'package-lock.json')).packages['node_modules/vessel-react'].version)
const starter = json(join(root, 'artifacts/manifest.json')).generator
assert.equal(command, 'npx create-vessel-app@latest my-app')
assert.equal(quickStart, command + '\ncd my-app\nnpm run dev')
assert.equal(new Set(paths).size, paths.length)
assert.deepEqual(chapters.slice(0, 2).map(c => c.path), ['/start', '/migration'])
assert.ok(!paths.includes('/from-next'))

// Keep the headline and the landing page medians tied to the downloadable rounds.
const report = json(join(dist, 'benchmarks.json'))
const delivery = json(join(dist, 'delivery.json'))
const released = delivery.runs[0]
const supplement = json(join(dist, 'benchmarks-alpha-16.json'))
const releaseFiles = file => json(join(dist, file))
const earlier = readSession(releaseFiles, '17')
const latest = readSession(releaseFiles, '18')
const latestLocal = latest.mac
const checked = verifyPublic(report, delivery, json(join(dist, 'benchmark-cloud.json')), supplement, earlier, latest)
function checkInitial(initial, observation = delivery) {
  const first = observation.runs[0]
  assert.deepEqual(initial.map(m => m.key), ['initial-form', 'initial-control'])
  for (const chart of initial) {
    assert.deepEqual(chart.values.map(v => v.id), ['vessel', 'next'])
    for (const row of chart.values) {
      const next = row.id === 'next'
      assert.equal(row.version, next ? first.versions.next : first.sdk.version)
      const visits = observation.runs.flatMap(run => run.wire.filter(v =>
        v.javaScriptEnabled && 'initial-' + v.variant === chart.key && (v.engine === 'next') === next))
      assert.equal(visits.length, 6)
      for (const visit of visits) {
        assert.equal(row.value, visit.jsBytes)
        assert.equal(row.html, visit.htmlBytes)
        assert.equal(row.inline, visit.inline.reduce((n, script) => n + script.bytes, 0))
      }
    }
  }
}
const median = values => {
  const list = values.toSorted((a, b) => a - b)
  return (list[Math.floor((list.length - 1) / 2)] + list[Math.floor(list.length / 2)]) / 2
}
const { paths: releasePaths, starter: creation } = report.releaseChecks
const sdkModes = ['linux-blood', 'mac-blood']
assert.deepEqual(releasePaths.map(p => p.id), [...sdkModes, ...sdkModes.map(id => id + '-gzip'), ...sdkModes.map(id => id + '-cache'), ...sdkModes.map(id => id + '-load')])
assert.deepEqual(creation.map(r => r.version), delivery.packages.map(p => p.version))
for (const batch of creation) {
  for (const [key, values] of Object.entries(batch)) {
    if (key === 'version') continue
    assert.equal(values.length, 12)
    assert.ok(values.every(n => Number.isFinite(n) && n >= 0))
  }
  assert.deepEqual(Object.keys(batch).sort(), ['install_bytes', 'version'])
}
for (const group of releasePaths) {
  const total = group.id.endsWith('-cache') ? 4 : 12
  assert.equal(new Set(group.rows.map(row => row.id)).size, total)
  assert.equal(new Set(group.rows.map(row => row.label + row.clients)).size, total)
  if (group.id.endsWith('-gzip')) {
    for (const type of ['catalog', 'opaque']) {
      const [hit, fresh] = ['warm', 'uncached'].map(s => group.rows.find(r => r.id === type + '-' + s))
      assert.equal(hit.clients, 32)
      assert.equal(fresh.clients, hit.clients)
      assert.equal(hit.count, fresh.count)
    }
  }
  for (const entry of group.rows) {
    assert.equal(entry.current.version, released.sdk.version)
    assert.equal(entry.prior.version, delivery.packages.at(-2).version)
    for (const arm of [entry.current, entry.prior]) {
      for (const metric of ['p50', 'p95', 'p99', 'cpu']) {
        assert.equal(arm[metric].length, 12)
        assert.ok(arm[metric].every(n => Number.isFinite(n) && n > 0))
      }
      assert.ok(arm.p50.every((n, i) => n > 0 && n <= arm.p95[i] && arm.p95[i] <= arm.p99[i]))
    }
    const diffs = entry.current.p50.map((n, i) => 100 * (1 - n / entry.prior.p50[i]))
    assert.ok(Math.abs(entry.paired - median(diffs)) < 1e-6)
    assert.equal(entry.wins, diffs.filter(x => x > 0).length)
    assert.equal(entry.current.status, entry.prior.status)
  }
}
for (const study of report.studies) {
  assert.equal(study.series[0].id, 'vessel')
  for (const row of study.series) {
    assert.ok(!['node', 'default', 'vite'].includes(row.id))
    assert.ok(report.frameworks[row.id].version)
    for (const name of Object.keys(report.units)) {
      assert.equal(row[name].length, study.rounds)
      assert.ok(row[name].every(n => Number.isFinite(n) && n > 0))
    }
  }
}
assert.equal(new Set(report.metrics.map(m => m.key)).size, 15)
assert.deepEqual([...new Set(report.metrics.map(m => m.group))], ['lead', 'Browser', 'Server', 'Development'])
for (const chart of report.metrics) {
  assert.ok(['ms', 'µs', 's', 'kB', 'MiB'].includes(chart.unit), 'Every bar must be lower-is-better')
  for (const row of chart.values) assert.ok(report.frameworks[row.id].version)
}
// Keep every displayed number reproducible from the downloadable observations.
assert.equal(report.frameworks.vessel.version, released.sdk.version)
assert.equal(released.sdk.version, '0.2.0-alpha.15')
assert.equal(released.sdk.integrity, delivery.packages.at(-1).integrity)
assert.equal(report.studies.length, 21)
assert.equal(new Set(report.studies.map(s => s.key + '/' + s.clients)).size, 21)
const current = ['vessel', 'next', 'pages', 'start', 'router-node', 'router', 'astro', 'nuxt', 'svelte']
const samples = { catalog: [12, 10000], shop: [16, 10240] }
for (const study of report.studies) {
  const shop = study.key.endsWith('shop')
  const extended = study.key.endsWith('wide-shop')
  assert.equal(study.vesselVersion, released.sdk.version)
  assert.ok([1, 32].includes(study.clients))
  assert.deepEqual([study.rounds, study.samples], extended ? [12, 10240] : shop ? samples.shop : samples.catalog)
  assert.deepEqual(study.series.map(r => r.id), study.key === 'pages' ? ['vessel', 'pages']
    : extended ? current.filter(id => id !== 'router')
    : shop ? ['vessel', 'next', 'pages', 'start', 'router-node'] : current)
  for (const row of study.series) {
    assert.ok(row.median.every((p50, i) => p50 <= row.end[i] && row.end[i] <= row.tail[i]))
  }
}
const sources = new Set(report.sources.map(s => s.id))
assert.equal(sources.size, report.sources.length)
for (const source of report.sources) {
  assert.match(source.sha256, /^[0-9a-f]{64}$/)
  assert.ok(Date.parse(source.started) < Date.parse(source.ended ?? source.lastTrialStarted))
}
for (const data of [...report.studies, ...report.metrics]) assert.ok(sources.has(data.source))
const supplemental = report.metrics.filter(m => ['Browser', 'Development'].includes(m.group))
assert.deepEqual(Object.keys(report.observations), supplemental.map(m => m.key))
for (const chart of supplemental) {
  const values = report.observations[chart.key]
  const ids = chart.values.map(r => r.id)
  assert.deepEqual(Object.keys(values), ids)
  if (chart.group === 'Browser') assert.deepEqual(ids, current)
  if (chart.source === 'build-catalog') assert.deepEqual(ids, current.filter(id => id !== 'router-node'))
  assert.equal(chart.count, chart.key === 'edit' ? 120 : chart.source === 'resident' ? 36 : 12)
  if (['startup', 'edit'].includes(chart.key)) {
    assert.equal(chart.source, 'dev-ready')
    const field = chart.key === 'edit' ? 'valid_series' : 'click_ok'
    assert.deepEqual(ids, Object.keys(report.development).filter(id => report.development[id][field] === 12))
    for (const id of ids) {
      assert.deepEqual(values[id], report.development[id].observations.map(row => row[chart.key]))
    }
  }
  for (const row of chart.values) {
    const rounds = values[row.id]
    assert.equal(row.version, report.frameworks[row.id].version)
    assert.equal(rounds.length, 12)
    assert.ok(rounds.every(n => Number.isFinite(n) && n > 0))
    assert.equal(Number(median(rounds).toFixed(5)), row.value, chart.key + ' ' + row.id)
  }
}
assert.deepEqual(Object.keys(report.firstDevelopment), Object.keys(report.development))
assert.equal(report.firstDevelopment.astro.click_ok, 11)
for (const trial of [...Object.values(report.development), ...Object.values(report.firstDevelopment)]) {
  assert.equal(trial.observations.length, 12)
  assert.deepEqual(trial.observations.map(o => o.round), Array.from({length: 12}, (_, i) => i + 1))
  assert.equal(trial.observations.filter(o => o.status === 'passed').length, trial.valid_series)
  assert.equal(trial.observations.reduce((n, o) => n + o.kept, 0), trial.retained)
  assert.equal(trial.observations.reduce((n, o) => n + o.edits, 0), trial.edits)
  assert.ok(trial.retained <= trial.edits && trial.edits <= 120)
}
// All 12 visits per configuration produced the same gzip byte totals.
const js = report.metrics.find(m => m.key === 'js')
assert.deepEqual([js.source, js.count, js.unit, js.values[0].version], ['browser-paired', 12, 'kB', released.sdk.version])
assert.ok(report.sources.some(source => source.id === js.source))
const bytes = Object.fromEntries(js.values.map(({ id, value }) => [id, Math.round(value * 1000)]))
assert.deepEqual(bytes, {
  vessel: 73789, next: 140865, pages: 125526, start: 118583, 'router-node': 112790, router: 112790,
  astro: 75085, nuxt: 80586, svelte: 38424
})
for (const [id, values] of Object.entries(report.observations.js)) {
  assert.ok(values.every(kb => Math.round(kb * 1000) === bytes[id]))
}
assert.deepEqual(report.sizes.map(p => p.id), ['blue-hour', 'index', 'darwin', 'linux'])
for (const panel of report.sizes) {
  const browser = ['index', 'blue-hour'].includes(panel.id)
  assert.deepEqual([panel.unit, panel.divisor], browser ? ['kB', 1000] : ['MB', 1000000])
  assert.deepEqual(panel.rows.map(r => r.id), browser ? current : current.filter(k => k !== 'router-node'))
  for (const { id, values } of panel.rows) {
    assert.equal(values.length, panel.columns.length)
    assert.ok(values.every(n => Number.isFinite(n) && n >= 0))
    const [primary, second, third, fourth] = values
    if (browser) {
      assert.ok(primary + second <= fourth)
      if (panel.id === 'blue-hour') assert.equal(primary, bytes[id])
    } else {
      assert.ok(primary <= second && third > 0 && fourth > 0)
      if (id === 'vessel') assert.equal(primary, delivery.packages.at(-1).compressed)
    }
  }
  if (!browser) {
    assert.equal(panel.rows[0].id, 'vessel')
    assert.deepEqual(panel.rows[0].values, panel.id === 'darwin'
      ? [912391, 17637325, 70919554, 587723] : [912391, 21216773, 79888708, 586435])
  }
}
const jsReduction = (100 * (1 - bytes.vessel / bytes.next)).toFixed(1)
assert.ok(js.detail.includes(jsReduction + '% less than ' + report.frameworks.next.name))
const at32 = key => report.studies.find(s => s.key === key && s.clients === 32)
const linux = at32('linux').series
const next = linux.find(s => s.id === 'next')
const vessel = linux[0]
const headline = report.headline
assert.equal(Number(median(vessel.median).toFixed(5)), headline.median)
assert.equal(vessel.median.filter((n, i) => n < next.median[i]).length, headline.wins)
assert.equal(Number(median(vessel.first).toFixed(5)), headline.ttfb)
const reductions = [
  ['median', headline.reduction], ['cpu', headline.cpuReduction], ['rss', headline.memoryReduction]
]
for (const [field, reduction] of reductions) {
  const percent = 100 * (1 - median(vessel[field]) / median(next[field]))
  assert.equal(Number(percent.toFixed(5)), reduction, field)
}
assert.deepEqual(report.metrics.filter(m => m.group === 'Server').map(m => m.key), ['cpu', 'memory', 'median', 'rss'])
for (const [key, study, measure] of [
  ['latency', 'linux', 'median'], ['cpu', 'linux', 'cpu'], ['memory', 'linux', 'rss'],
  ['median', 'ssr', 'median'], ['rss', 'ssr', 'rss']
]) {
  const metric = report.metrics.find(m => m.key === key)
  assert.equal(metric.source, at32(study).source)
  assert.deepEqual(metric.values, at32(study).series.map(row => ({
    id: row.id, value: Number(median(row[measure]).toFixed(5))
  })))
}

// Both views use one React Router series. The full report also includes Pages Router.
function checkCatalogCharts(charts) {
  for (const chart of charts) {
    const source = report.metrics.find(m => m.key === chart.key)
    assert.ok(source, chart.key)
    const adapter = source.values.some(row => row.id === 'router-node')
    const values = source.values.filter(row => (!adapter || row.id !== 'router'))
      .map(row => row.id === 'router-node' ? { ...row, id: 'router' } : row)
      .sort((a, b) => a.value - b.value)
    assert.deepEqual(chart.values, values, chart.key)
    assert.equal(chart.unit, source.unit)
    assert.equal(chart.precision, source.precision)
  }
}

// Check the entire output, including unreferenced files. A successful request for
// the homepage alone would miss accidental publication of the server bundle.
const files = new Set()
assert.ok(lstatSync(dist).isDirectory())
for (const item of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (item.isDirectory()) continue
  assert.ok(item.isFile(), 'Unexpected link or special file: ' + item.name)
  files.add('/' + relative(dist, join(item.parentPath, item.name)))
}
const pages = paths.flatMap(path => {
  const base = '/_pages' + (path === '/' ? '/home' : path)
  return [base + '.html', base + '.json']
})
for (const asset of manifest.assets) checkAsset(asset)
const archiveRoot = '/benchmark-reports'
const snapshots = reportFiles.map(file => archiveRoot + '/' + file)
assert.deepEqual(files, new Set([...pages, ...manifest.assets.map(a => a.path), ...snapshots, '/robots.txt', '/sitemap.xml']))
for (const ext of ['html', 'json']) assert.ok(!files.has('/_pages/from-next.' + ext))
for (const [kind, path, file] of [
  ['asset', '/_bless/app-AK6NODTM.js', 'server/page.mjs'],
  ['asset', '/_bless/manifest.json', 'client/manifest.json'],
  ['asset', '/_bless/../manifest.json', 'client/../manifest.json'],
  ['public', '/private.md', 'public/private.md'],
  ['public', '/og/private.png', 'public/og/private.png'],
  ['public', '/private.server.ts', 'public/private.server.ts'],
  ['public', '/private.md', 'public/private.md'],
  ['public', '/type/inter-LICENSE.txt', 'public/../requests.json'],
  ['public', '/river/demo.js', 'public/river/demo.js'],
  ['public', '/art/old.webp', 'public/art/old.webp'],
  ['public', '/blessjs.tgz', 'public/blessjs.tgz']
]) assert.throws(() => checkAsset({ kind, path, file }), assert.AssertionError)

// Link previews must work from the initial HTML, before any client script runs.
function checkMetadata(document, path) {
  const head = document.split('</head>')[0]
  const title = head.match(/<title>([^<]+)<\/title>/)?.[1]
  const tags = [...head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)"/g)]
  const meta = Object.fromEntries(tags.map(([, key, value]) => [key, value]))
  assert.equal(Object.keys(meta).length, tags.length, 'Duplicate metadata on ' + path)
  assert.ok(title && meta.description, path)
  assert.equal(meta['og:url'], 'https://vesseljs.com' + path)
  const canonicals = [...head.matchAll(/<link rel="canonical" href="([^"]+)"/g)]
  assert.deepEqual(canonicals.map(match => match[1]), [meta['og:url']], path)
  assert.equal(meta['twitter:card'], 'summary_large_image')
  const file = path === '/' ? '/og.png' : '/og' + path + '.png'
  const png = readFileSync(join(dist, file))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file)
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], file)
  const version = createHash('sha256').update(png).digest('hex').slice(0, 12)
  for (const prefix of ['og:', 'twitter:']) {
    assert.equal(meta[prefix + 'title'], title, path)
    assert.equal(meta[prefix + 'description'], meta.description, path)
    assert.equal(meta[prefix + 'image'], 'https://vesseljs.com' + file + '?v=' + version, path)
    assert.equal(meta[prefix + 'image:alt'], title, path)
  }
  if (path === '/') {
    assert.equal(meta.description, 'Everything you love about React, powered by a native server written in Blood.')
    assert.ok(document.includes('<p>' + meta.description + '</p>'))
  }
}

// Exercise the source patterns and ordered Accept conditions used by vercel.json.
// A preview is still needed to verify CDN behavior.
function matches(source, path) {
  if (source === '/' || source === archiveRoot || source === archiveRoot + '/') return path === source
  // Vercel matches the bare path and nonempty segments here, but skips a lone trailing slash.
  if (source === archiveRoot + '/:path*') return path === archiveRoot ||
    (path.startsWith(archiveRoot + '/') && path.length > archiveRoot.length + 1)
  if (source.startsWith('/benchmarks/:study(')) {
    assert.match(source, /^\/benchmarks\/:study\([a-z0-9|-]+\)$/)
    return new RegExp('^' + source.replace(':study', '') + '$').test(path)
  }
  assert.match(source, /^\/:page\([a-z|-]+\)(?:\.md)?$/)
  return new RegExp('^' + source.replace(':page', '').replace('.md', '\\.md') + '$').test(path)
}
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname
  const redirect = config.redirects.find(rule => rule.source === path)
  if (redirect) return res.writeHead(redirect.permanent ? 308 : 307, { location: redirect.destination }).end()
  for (const rule of config.headers) {
    if (matches(rule.source, path)) for (const { key, value } of rule.headers) res.setHeader(key, value)
  }
  let target = path.endsWith('/') && files.has(path + 'index.html') ? path + 'index.html' : path
  if (!files.has(target)) {
    const rewrite = config.rewrites.find(rule => matches(rule.source, path) &&
      (!rule.has || rule.has.every(({ type, key, value }) =>
        type === 'header' && new RegExp('^' + value + '$').test(req.headers[key] ?? ''))))
    if (rewrite) target = rewrite.destination.replace(':page', path.slice(1)).replace(':study', path.split('/').at(-1))
  }
  if (!files.has(target)) return res.writeHead(404).end()
  if (!res.hasHeader('Content-Type')) res.setHeader('Content-Type', mime(target))
  res.end(readFileSync(join(dist, target)))
})

try {
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  const get = (path, accept = '*/*') => fetch(origin + path, { headers: { accept }, redirect: 'error' })
  const robots = await get('/robots.txt')
  assert.equal(robots.status, 200)
  assert.match(robots.headers.get('content-type'), /^text\/plain\b/)
  assert.equal(await robots.text(), 'User-agent: *\nAllow: /\n\nSitemap: https://vesseljs.com/sitemap.xml\n')
  const sitemap = await get('/sitemap.xml')
  assert.equal(sitemap.status, 200)
  assert.match(sitemap.headers.get('content-type'), /^application\/xml\b/)
  const xml = await sitemap.text()
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
  assert.ok(xml.trimEnd().endsWith('</urlset>'))
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])
  assert.deepEqual(urls.sort(), paths.map(path => 'https://vesseljs.com' + path).sort())
  for (const [source, destination] of [['/docs', '/start'], ['/from-next', '/migration#nextjs']]) {
    const old = await fetch(origin + source, { redirect: 'manual' })
    assert.equal(old.status, 308, source)
    assert.equal(old.headers.get('location'), destination, source)
    assert.ok(!config.rewrites.some(rule => matches(rule.source, source)), source)
  }
  const index = await get('/llms.txt', 'text/plain')
  assert.equal(index.status, 200)
  assert.match(index.headers.get('content-type'), /^text\/plain\b/)
  const guideIndex = await index.text()
  assert.match(guideIndex, /^# Vessel\n/)
  assert.equal(guideIndex, expectedGuideIndex())
  const markdownPages = new Map()
  for (const { path } of [...chapters, benchmarkPage]) {
    const file = path + '.md'
    assert.ok(guideIndex.includes('https://vesseljs.com' + file))
    assert.ok(config.headers.some(rule => matches(rule.source, file) &&
      rule.headers.some(h => h.key.toLowerCase() === 'content-type' && h.value.startsWith('text/markdown'))))
    const response = await get(file, 'text/markdown')
    assert.equal(response.status, 200, file)
    assert.match(response.headers.get('content-type'), /^text\/markdown\b/, file)
    const body = await response.text()
    assert.match(body, /^# .+/, file)
    assert.doesNotMatch(body, /\]\((?:\/|#)|<!doctype html|<script id="__bless"/i, file)
    markdownPages.set(path, body)
  }
  const results = markdownPages.get('/benchmarks')
  assert.ok(results.includes('| Vessel 0.2.0-alpha.15 | 5.778 | 11.025 | 12.627 |'))
  assert.ok(results.includes('/benchmark-cloud.json)'))
  assert.ok(results.includes('| 1.11 | 2.45 | 22,939 |'), 'The Markdown guide includes the Linux catalog medians')
  assert.ok(results.includes('| 2 | 16 | Vessel | 9,747 |'), 'The repeat run is readable without scripts')
  assert.doesNotMatch(results, /\b(?:NaN|undefined|vite|standalone)\b|Vessel default|Vessel on Node/i)
  const excluded = /\bvite\b|standalone|Vessel default|Vessel on Node/i
  for (const file of ['benchmarks.json', 'benchmark-cloud.json', 'delivery.json', 'benchmarks-alpha-16.json', 'benchmarks-alpha-17.json', 'benchmarks-dev-17.json', 'benchmarks-linux-17.json',
    'benchmarks-alpha-18.json', 'benchmarks-dev-18.json', 'benchmarks-linux-18.json', 'benchmarks-stress-18.json', ...studies.flatMap(s => [s.download, s.cloudDownload].filter(Boolean))]) {
    assert.doesNotMatch(readFileSync(join(dist, file), 'utf8'), excluded, file)
  }
  const agentGuide = await get('/start.md', 'text/markdown')
  assert.equal(agentGuide.status, 200)
  assert.match(agentGuide.headers.get('content-type'), /^text\/markdown\b/)
  const startText = await agentGuide.text()
  assert.match(startText, /^# Start a Vessel app/)
  assert.ok(startText.includes(command.replace('npx ', 'npx --yes ')))
  assert.ok(startText.includes('npm run dev -- --no-open --port 0'))
  assert.doesNotMatch(startText, /<!doctype html|<script id="__bless"/i)
  // Check section anchors as well as page paths, including links from the text-only guides.
  const idsByPath = new Map()
  function checkLink(source, href) {
    const url = new URL(href, 'https://vesseljs.com' + source)
    if (url.origin !== 'https://vesseljs.com') return
    const { pathname, hash } = url
    assert.ok(paths.includes(pathname) || files.has(pathname), source + ' links to ' + href)
    if (hash && paths.includes(pathname)) {
      if (!idsByPath.has(pathname)) {
        const html = readFileSync(join(dist, '_pages', (pathname.slice(1) || 'home') + '.html'), 'utf8')
        idsByPath.set(pathname, new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])))
      }
      assert.ok(idsByPath.get(pathname).has(decodeURIComponent(hash.slice(1))), source + ' links to ' + href)
    }
  }
  for (const [path, text] of [['/llms.txt', guideIndex], ...markdownPages]) {
    for (const [, href] of text.matchAll(/\]\((https:\/\/vesseljs\.com[^)]+)\)/g)) checkLink(path, href)
  }
  const markdownPath = '/migration.md'
  assert.ok(manifest.assets.some(a => a.kind === 'public' && a.path === markdownPath))
  assert.match(mime(markdownPath), /^text\/markdown\b/)
  const headers = config.headers.filter(rule => matches(rule.source, markdownPath)).flatMap(rule => rule.headers)
  assert.match(headers.find(h => h.key.toLowerCase() === 'content-type')?.value, /^text\/markdown\b/)
  const markdown = await get(markdownPath, 'text/markdown')
  assert.equal(markdown.status, 200)
  assert.match(markdown.headers.get('content-type'), /^text\/markdown\b/)
  const instructions = await markdown.text()
  assert.match(instructions, /^# .+/)
  assert.match(instructions, /https:\/\/vesseljs\.com\/migration(?:[)\s]|$)/)
  assert.doesNotMatch(instructions, /\/from-next\b/)
  assert.doesNotMatch(instructions, /<!doctype html|<script id="__bless"/i)
  for (const path of [archiveRoot, archiveRoot + '/', ...snapshots]) {
    const response = await get(path)
    assert.equal(response.status, 200, path)
    assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow, noarchive', path)
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer', path)
    const text = await response.text()
    assert.doesNotMatch(text, /\/Users\/|\/private\/tmp\/|\.work\/|"argv"\s*:/, path)
    if (path.endsWith('.json')) JSON.parse(text)
    if (path.endsWith('.html') || path.endsWith('alpha-15.js') || path === archiveRoot) {
      assert.doesNotMatch(text, /\bvite\b|standalone|Vessel default|Vessel on Node|direct Node/i, path)
    }
    if (path === archiveRoot + '/report.css') {
      assert.equal(text.match(/data:font\/woff2;base64,/g)?.length, 3)
      assert.doesNotMatch(text, /font-display:\s*swap/)
    }
    if (path === archiveRoot + '/') assert.equal(text, readFileSync(join(dist, path, 'index.html'), 'utf8'))
    if (path !== archiveRoot && !path.endsWith('/') && !path.endsWith('.html')) continue
    assert.match(text, /<meta name="robots" content="noindex,nofollow,noarchive">/, path)
    const style = text.indexOf('href="/benchmark-reports/report.css"')
    const script = text.indexOf('src="/benchmark-reports/report.js"')
    assert.ok(style >= 0 && script > style && script < text.indexOf('</head>'), path)
    assert.match(text, /class="report-brand" href="\/benchmark-reports"[^>]*>Vessel<\/a>/, path)
    assert.match(text, /<button [^>]*id="theme" [^>]*aria-keyshortcuts="t"/, path)
    assert.doesNotMatch(text, /data:font\/|VesselJS/i, path)
    for (const [, href] of text.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) {
      const url = new URL(href, origin + path)
      assert.equal(url.origin, origin, path)
      assert.ok(url.pathname === archiveRoot || snapshots.includes(url.pathname), path + ' links to ' + href)
    }
    if (path === archiveRoot) {
      for (const file of snapshots.filter(file => file.endsWith('.html') && !file.endsWith('/index.html'))) {
        assert.ok(text.includes('href="' + file + '"'), 'Missing report ' + file)
      }
    }
  }
  for (const path of paths) {
    const html = await get(path, 'text/html')
    const data = await get(path, navigation)
    for (const response of [html, data]) {
      assert.equal(response.status, 200, path)
      assert.equal(response.headers.get('vary'), 'Accept')
      assert.equal(response.headers.get('cache-control'), 'no-store')
    }
    assert.match(html.headers.get('content-type'), /^text\/html\b/)
    assert.match(data.headers.get('content-type'), /^application\/json\b/)
    const document = await html.text()
    checkMetadata(document, path)
    assert.ok(document.includes('<meta name="generator" content="Vessel ' + sdk.version + '"'), path)
    assert.ok(!document.includes(released.sdk.integrity), 'Raw observations embedded on ' + path)
    assert.doesNotMatch(document, /\/from-next\b/, path)
    assert.equal(html.headers.has('x-robots-tag'), false, path)
    assert.ok(!document.includes(archiveRoot), 'Listed report archive on ' + path)
    const state = await data.json()
    const compatibility = await get(path, 'application/vnd.bless+json')
    assert.deepEqual(await compatibility.json(), state, 'Older clients must receive navigation data')
    const embedded = document.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)
    assert.ok(embedded, 'Missing embedded state on ' + path)
    assert.deepEqual(JSON.parse(embedded[1]), state, path)
    assert.deepEqual(Object.keys(state).sort(), ['build', 'data', 'index', 'route'])
    assert.deepEqual(Object.keys(state.route).sort(), ['css', 'id', 'modules', 'pattern'])
    assert.equal(state.build, manifest.id)
    const guide = chapters.find(chapter => chapter.path === path)
    const edition = studies.find(s => s.path === path)
    assert.equal(state.route.pattern, guide ? '/[guide]' : edition ? '/benchmarks/[study]' : path)
    if (edition) {
      assert.equal(state.data.version, edition.version)
      assert.ok(document.includes('<h1>' + edition.topic + '</h1>'))
      assert.ok(document.includes('href="/benchmarks#history"'))
      assert.ok(document.includes('href="' + edition.download + '" download'))
      const snapshot = json(join(dist, edition.download))
      const result = state.data.report
      if (edition.cloudDownload) {
        assert.ok(document.includes('href="' + edition.cloudDownload + '" download'))
        const archive = json(join(dist, edition.cloudDownload))
        const { registered } = archive.summary
        const rows = archive.blocks.registered.map(values => Object.fromEntries(archive.columns.map((key, i) => [key, values[i]])))
        assert.equal(rows.length, 30 * 12 * 5)
        assert.equal(rows.reduce((sum, row) => sum + row.validated, 0), result.cloud.requests)
        assert.ok(rows.every(row => row.invalid === 0 && row.errors === 0))
        const pairs = archive.pairs.map(({ pair, cell, pairedPct }) => {
          const blocks = rows.filter(row => row.pair === pair)
          const candidate = blocks.filter(row => row.server === 'vessel')
          assert.equal(candidate.length, 12)
          for (const server of ['next', 'pages', 'start', 'router-node']) {
            const changes = candidate.map(row => {
              const peer = blocks.find(other => other.round === row.round && other.server === server)
              return 100 * (1 - row.p50_us / peer.p50_us)
            })
            assert.ok(Math.abs(median(changes) - pairedPct[server]) < 1e-6)
          }
          return { cell, blocks, flagged: blocks.some(row => row.flags.length) }
        })
        assert.equal(pairs.length, result.cloud.pairs)
        assert.equal(pairs.filter(p => p.flagged).length, result.cloud.flaggedPairs)
        assert.ok(!('passed' in result.cloud))
        assert.deepEqual(result.cloud.previous, archive.summary.defaultPair.cells[0].changes[0])
        for (const group of result.cloud.cells) {
          const selected = pairs.filter(p => group.key === 'all' || p.cell === group.key || p.cell.split('-').includes(group.key))
          assert.equal(group.pairs, selected.length)
          for (const server of group.servers) {
            for (const name of ['p50', 'p95', 'p99']) {
              const times = selected.map(pair =>
                median(pair.blocks.filter(row => row.server === server.id).map(row => row[name + '_us'])) / 1000)
              assert.ok(Math.abs(server[name] - median(times)) < 0.000001, name + '/' + server.id)
            }
          }
        }
      }
      if (result.kind === 'record') {
        checkInitial(result.release.initial, snapshot)
        assert.deepEqual(result.release.packages, snapshot.packages.map(({ version, compressed }) => ({ version, compressed })))
        assert.equal(snapshot.runs[0].sdk.version, edition.version)
      } else {
        assert.equal(snapshot.frameworks.vessel.version, edition.version)
        assert.deepEqual(result.trials.studies, snapshot.studies)
        assert.deepEqual(result.trials.frameworks, snapshot.frameworks)
        for (const trial of snapshot.studies) {
          assert.equal(trial.vesselVersion, edition.version)
          assert.equal(trial.series[0].id, 'vessel')
          for (const row of trial.series) {
            assert.ok(snapshot.frameworks[row.id])
            for (const key of Object.keys(snapshot.units)) {
              assert.equal(row[key].length, trial.rounds)
              assert.ok(row[key].every(Number.isFinite))
            }
          }
        }
        for (const metric of [...result.browser, ...result.development]) {
          const values = Object.entries(snapshot.observations[metric.key])
            .map(([id, rounds]) => ({ id, value: median(rounds) })).sort((a, b) => a.value - b.value)
          assert.deepEqual(metric.values, values, metric.key)
        }
      }
    }
    if (guide) {
      assert.equal(state.data.path, path)
      assert.equal(state.data.title, guide.title)
      const heading = document.match(/<h1\b[^>]*>([^<]+)<\/h1>/)?.[1]
      assert.ok(heading && document.includes('property="og:image:alt" content="' + heading + ' · Vessel"'), path)
    }
    assert.doesNotMatch(document, /create-bless-|\bblessjs\b|VesselJS/, path)
    assert.doesNotMatch(document, /classList\.add\(["']starting["']\)|Skip introduction/, path)
    assert.equal(document.includes('id="hero-frame"'), path === '/')
    if (path === '/changelog') {
      const versions = releases.map(release => release.version)
      assert.equal(versions[0], sdk.version, 'Keep the latest changelog entry and the docs SDK in sync')
      assert.ok(versions.includes(supplement.packages[1].framework.version), 'Missing local comparison release')
      assert.ok(versions.includes(released.sdk.version), 'Benchmark version is missing from the changelog')
      assert.equal(new Set(versions).size, versions.length)
      assert.deepEqual(state.data.releases.map(release => release.version), versions)
      const entries = document.match(/<article\b[^>]*>[\s\S]*?<\/article>/g) ?? []
      assert.equal(entries.length, releases.length)
      for (const [i, { version, published, guide }] of releases.entries()) {
        const entry = entries[i]
        assert.ok(Date.parse(published) < (i ? Date.parse(releases[i - 1].published) : Infinity), 'Newest first')
        assert.ok(entry.includes('id="v' + version + '"') && entry.includes('href="#v' + version + '"'), version)
        assert.ok(entry.includes('href="https://www.npmjs.com/package/vessel-react/v/' + version + '"'), version)
        assert.ok(entry.includes('dateTime="' + published + '"'), version)
        assert.equal(entry.includes('>Latest<'), i === 0)
        if (guide) {
          assert.ok(entry.includes('href="' + guide.href + '"'), version)
          const [target, anchor] = guide.href.split('#')
          assert.ok(paths.includes(target), guide.href)
          if (anchor) {
            const page = await get(target, 'text/html')
            assert.ok((await page.text()).includes('id="' + anchor + '"'), guide.href)
          }
        }
      }
    }
    if (path === '/') {
      assert.doesNotMatch(document, /Vessel on Node|Higher is better/)
      const { metrics, frameworks } = state.data.benchmarks
      const home = checked.current
      assert.deepEqual(frameworks, home.frameworks)
      assert.deepEqual(metrics.map(({ key, unit, precision, values }) => ({ key, unit, precision, values })), home.metrics)
      assert.ok(metrics[0].detail.includes('receiving the full HTML page'))
      assert.ok(document.includes('Median response time'))
      assert.equal(frameworks.router.name, 'React Router')
      assert.doesNotMatch(document, /React Router (?:Serve|Node)|router-node|Next.js Pages Router/)
      assert.deepEqual(metrics.map(m => m.key), ['latency', 'memory', 'js', 'build', 'edit'])
      const { median: p50, reduction: percent } = home.headline
      assert.deepEqual(state.data.benchmarks.headline, home.headline)
      assert.deepEqual(Object.keys(state.data.benchmarks).sort(), ['frameworks', 'headline', 'metrics'])
      assert.equal(frameworks.vessel.name, 'Vessel')
      assert.deepEqual(Object.keys(frameworks).sort(), ['astro', 'next', 'nuxt', 'router', 'start', 'svelte', 'vessel'])
      const charts = document.match(/<section\b[^>]*\bid="benchmarks"[^>]*>(.*?)<footer\b/s)?.[1]
      assert.ok(charts, 'Missing benchmark section')
      assert.doesNotMatch(charts, /\bNode(?:\.js)?\b|download|<button\b|role="(?:button|tab|tablist)"/)
      assert.deepEqual(Array.from(charts.matchAll(/data-metric="([^"]+)"/g), m => m[1]), metrics.map(m => m.key))
      assert.deepEqual(Array.from(charts.matchAll(/data-series="([^"]+)"/g), m => m[1]),
        metrics.flatMap(m => m.values.map(row => row.id)))
      assert.equal(charts.match(/>React Router\b/g)?.length, metrics.filter(m => m.values.some(v => v.id === 'router')).length)
      assert.equal(charts.match(/href="\/benchmarks"/g)?.length, 1)
      assert.ok(charts.includes('See all benchmarks'))
      assert.match(charts, /class="benchmarkHeading"[^]*?href="\/benchmarks"[^>]*>See all benchmarks/)
      assert.doesNotMatch(charts, /Cloud pairs|timing warning|cloudFinding|Vite|standalone|Vessel default|Apple M4 Pro/i)
      assert.match(charts, /Vessel(?:<!-- -->)? vs\. /)
      assert.doesNotMatch(document, /Signed-in record shop|JSON API|p95 response time/)
      assert.ok(charts.includes(Math.abs(percent).toFixed(1) + '%'))
      assert.ok(charts.includes(percent >= 0 ? 'Lower' : 'Higher') && charts.includes('median response time'))
      assert.doesNotMatch(charts, /Median of \d+ rounds|Fresh HTML|Linux ARM64 VM|32 concurrent clients/i)
      assert.ok(charts.includes('/benchmarks#methodology'))
      assert.ok(charts.includes('v' + latestLocal.packages[1].framework.version))
      assert.doesNotMatch(document, /(?:Play|Pause)(?:<!-- -->)? motion/)
      assert.ok(document.includes('<title>Vessel - The fastest React framework</title>'))
      assert.match(document, /The fastest <br\s*\/?>React framework/)
      assert.ok(document.includes('href="/llms.txt"'))
      assert.ok(document.includes('property="og:site_name" content="Vessel"'))
      assert.equal(document.split('<code>Start a Vessel app via https://vesseljs.com/start.md</code>').length - 1, 2)
    } else {
      assert.match(document, /<title>[^<]+ [—·] Vessel<\/title>/, path)
    }
    if (path === '/benchmarks') {
      const { initial, packages, reads } = state.data.trials.release
      checkInitial(initial)
      assert.deepEqual(packages, delivery.packages.map(({version, compressed}) => ({version, compressed})))
      assert.equal(reads.length, delivery.runs.length)
      for (const [run, series] of reads.entries()) {
        assert.deepEqual(series.map(s => s.clients), [16, 1])
        for (const { clients, rows } of series) {
          assert.deepEqual(rows.map(row => row.engine), ['blood', 'next'])
          for (const row of rows) {
            const blocks = delivery.runs[run].http.filter(b => b.engine === row.engine && b.clients === clients)
            assert.equal(blocks.length, 8)
            for (const key of ['rate', 'p50', 'p95', 'p99'])
              assert.equal(row[key], median(blocks.map(b => b[key === 'rate' ? 'perSecond' : key])))
          }
        }
      }
      assert.ok(document.includes('href="/delivery.json" download'))
      assert.ok(document.includes('href="/benchmarks-alpha-16.json" download'))
      assert.ok(document.includes('href="/changelog#v0.2.0-alpha.16"'))
      assert.ok(document.includes('href="/benchmarks-alpha-17.json" download'))
      assert.ok(document.includes('href="/benchmarks-alpha-18.json" download'))
      assert.ok(document.includes('href="#dev-18"'))
      assert.equal(state.data.groups[0].title, 'Vessel alpha.18')
      for (const [id, source, verified] of [
        ['alpha-16', supplement, checked.followup],
        ['alpha-17', earlier.mac, checked.previous],
        ['alpha-18', latestLocal, checked.latest],
      ]) {
        const update = state.data.groups.flatMap(g => g.sections).find(s => s.id === id)
        assert.ok(update.text[0].includes('alpha.15'))
        assert.equal(update.followup.length, 40)
        assert.equal(update.followup.length, verified.panels.length)
        for (const [i, panel] of verified.panels.entries()) {
          const view = update.followup[i]
          assert.equal(view.id, panel.id)
          assert.equal(view.rounds, source.rounds)
          assert.equal(view.columns.length, panel.columns)
          assert.equal(view.rows.length, panel.rows.length)
          assert.deepEqual(view.columns, source.tests[i]?.columns ?? (view.id.startsWith('path-') ? source.pathColumns : source.listColumns))
          if (view.id.startsWith('path-')) {
            const route = source.paths.find(p => p.id === view.id)
            assert.ok(view.detail.includes(route.clients + ' clients on the same computer'))
            assert.ok(view.detail.includes('HTTP ' + route.configurations['current-blood'].status))
          }
          for (const expected of panel.rows) {
            const row = view.rows.find(r => r.id === expected.id)
            assert.deepEqual(row.metrics, expected.metrics)
            const version = source.servers[row.id]?.version ?? source.packages[Number(row.id.startsWith('current-'))].framework.version
            assert.equal(row.version, version)
          }
        }
      }
      assert.deepEqual(state.data.trials.frameworks, report.frameworks)
      assert.deepEqual(state.data.groups.map(g => g.id), ['current', 'browser', 'development', 'machines', 'releases', 'server', 'methodology'])
      const sections = state.data.groups.flatMap(g => g.sections)
      const stress = sections.find(s => s.id === 'stress-18')
      const display = n => n.toLocaleString('en-US')
      const peak = checked.stress.vessel.find(r => r.level === 256)
      assert.equal(stress.collapsed, true)
      assert.equal(stress.download.path, '/benchmarks-stress-18.json')
      assert.ok(document.includes('href="/benchmarks-stress-18.json" download'))
      assert.ok(results.includes('/benchmarks-stress-18.json)'))
      assert.ok(stress.text[0].includes(peak.affected + ' of 20 launches'))
      assert.ok(stress.text[0].includes(display(peak.warm502) + ' HTTP 502 responses in 40,960 warmup attempts'))
      assert.ok(stress.text[0].includes((100 * peak.warm502 / 40960).toFixed(1) + '%'))
      assert.ok(stress.text[1].includes('40,960 warmup attempts and 409,600 timed attempts'))
      assert.ok(stress.text[2].includes(display(peak.recovery) + ' failures in 40,960 attempts'))
      const { together, staged, later } = checked.stress.opening
      assert.ok(stress.after.includes(display(together) + ' failures in 4,096 first requests'))
      assert.ok(stress.after.includes('groups of 32 produced ' + display(staged) + ' failures'))
      assert.ok(stress.after.includes(display(later) + ' failures in 57,344 attempts'))
      assert.deepEqual(stress.comparison.rows, checked.stress.vessel.map(r =>
        [String(r.level), display(r.warm), display(r.timed), r.p95.toFixed(2)]))
      const downloads = sections.find(s => s.id === 'package-versions')
      const recent = downloads.comparison.rows[0]
      assert.equal(downloads.title, 'npm downloads through ' + recent[0].split('-')[1])
      assert.ok(downloads.text[0].includes(recent[0]))
      assert.deepEqual(downloads.comparison.rows.find(row => row[0] === '0.2.0-alpha.18'),
        ['0.2.0-alpha.18', '837,453', '80,292'])
      for (const [edition, summary] of [['17', checked.previousSummary], ['18', checked.current]]) {
        const linuxSection = sections.find(s => s.id === 'linux-' + edition)
        assert.equal(linuxSection.followup.length, 4)
        const completion = summary.linuxChanges.next
        assert.ok(linuxSection.text.includes('Vessel had a lower median response time than Next.js App Router in ' +
          completion.wins + ' of 12 rounds. The within-round reduction ranged from ' +
          completion.min.toFixed(1) + '% to ' + completion.max.toFixed(1) + '%. These are repeated runs on one machine.'))
        if (edition === '18') {
          const [low, high] = summary.linuxChanges.leaveOneOut
          assert.ok(linuxSection.text[0].includes('one matched round at a time, the reduction ranged from ' +
            low.toFixed(2) + '% to ' + high.toFixed(2) + '%.'))
        }
        const prior = summary.linuxChanges.vessel
        const comparison = percent => Math.abs(percent) < .05 ? 'within 0.05% of the reference' :
          Math.abs(percent).toFixed(1) + (percent > 0 ? '% lower' : '% higher')
        assert.ok(linuxSection.text.includes('Alpha.' + edition + ' had a lower median response time than alpha.15 in ' + prior.wins +
          ' of 12 rounds. Across paired rounds, the median change was ' + comparison(prior.median) +
          '. Individual results ranged from ' + comparison(prior.min) + ' to ' + comparison(prior.max) + '.'))
        assert.ok(document.includes('href="/benchmarks-linux-' + edition + '.json" download'))
        assert.ok(results.includes('/benchmarks-linux-' + edition + '.json)'))
        for (const [i, panel] of summary.linuxPanels.entries()) {
          const view = linuxSection.followup[i]
          assert.equal(view.id, panel.id)
          assert.deepEqual(view.rows.map(({ id, metrics }) => ({ id, metrics })), panel.rows)
        }
        const dev = sections.find(s => s.id === 'dev-' + edition)
        assert.equal(linuxSection.collapsed, true)
        assert.equal(dev.collapsed, true)
        const number = n => n === null ? 'Incomplete' : n.toLocaleString('en-US', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
        assert.deepEqual(dev.comparison.rows, Object.values(summary.launches).map(d =>
          [d.label + ' v' + d.version, number(d.startup), number(d.edit), d.kept + ' / ' + d.total]))
        assert.ok(document.includes('href="/benchmarks-dev-' + edition + '.json" download'))
        assert.ok(results.includes('/benchmarks-dev-' + edition + '.json)'))
        assert.ok(results.includes('Vessel’s median response time was ' + summary.headline.median.toFixed(3) + ' ms.'))
      }
      assert.deepEqual(sections.find(s => s.id === 'sizes').sizes, report.sizes)
      const modes = sections.find(s => s.id === 'server-modes').text.join(' ')
      for (const phrase of ['Blood for HTTP', 'separate Node.js process', 'npm run build', 'npm start']) assert.ok(modes.includes(phrase))
      const controls = sections.find(s => s.id === 'release').changes
      assert.deepEqual(controls, releasePaths.map(({ id, label, rows }) => ({
        id, label, rows: rows.map(row => ({
          id: row.id, label: row.label, clients: row.clients,
          values: Object.fromEntries(['p50', 'p95', 'p99', 'cpu'].map(metric => {
            const a = row.prior[metric], b = row.current[metric]
            return [metric, {
              before: median(a), after: median(b),
              paired: median(a.map((prev, i) => 100 * (1 - b[i] / prev))),
              rounds: a.length, wins: a.filter((prev, i) => b[i] < prev).length
            }]
          }))
        }))
      })))
      const releaseText = sections.find(s => s.id === 'release').text.join(' ')
      const linuxSdk = id => controls.find(group => group.id === 'linux-blood-' + id)
      const large = linuxSdk('load').rows.find(row => row.id === 'opaque-c64').values
      assert.equal(large.p50.wins, 12)
      assert.equal(large.p95.wins, 0)
      const full = releasePaths.find(group => group.id === 'linux-blood-load').rows.find(row => row.id === 'opaque-c64')
      assert.ok(full.current.p95.every((n, i) => n > full.prior.p95[i]))
      for (const item of [large.p50, large.p95, linuxSdk('load').rows.find(row => row.id === 'opaque-c32').values.p95,
        linuxSdk('gzip').rows.find(row => row.id === 'opaque-high').values.p95]) {
        assert.ok(releaseText.includes(Math.abs(item.paired).toFixed(1) + (item.paired > 0 ? '% less' : '% more')))
      }
      const timing = sections.find(s => s.id === 'static-export')
      assert.deepEqual(timing.comparison.rows, report.releaseChecks.exports.map(item => [
        'α' + item.version.split('.').at(-1), String(item.concurrency),
        ...[item.immediate, item.delayed].map(t => median(t).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' ms')
      ]))
      const setup = creation.at(-1)
      const build = sections.find(s => s.id === 'first-build').text.join(' ')
      assert.ok(build.includes(median(setup.install_bytes).toLocaleString('en-US')))
      assert.deepEqual(state.data.cloud, report.cloud)
      assert.ok(document.includes('href="/benchmark-cloud.json" download'))
      assert.ok(document.includes('data-cloud="registered"'))
      assert.ok(!document.includes('registrationSHA256'))
      assert.ok(document.includes(report.cloud.registered.pairs + ' server and load generator pairs'))
      assert.ok(document.includes(report.cloud.registered.requests.toLocaleString('en-US') + ' checked responses'))
      const archive = json(join(dist, 'studies/alpha-15.json'))
      assert.deepEqual(archive.observations, report.observations)
      assert.deepEqual(archive.studies, report.studies)
      const oldCloud = json(join(dist, 'studies/alpha-15-cloud.json'))
      const detailed = json(join(dist, 'benchmark-cloud.json'))
      assert.equal(oldCloud.registrationSHA256, detailed.registrationSHA256)
      const oldColumns = oldCloud.columns.map(c => detailed.columns.indexOf(c))
      assert.ok(oldColumns.every(i => i >= 0))
      for (const [key, blocks] of Object.entries(detailed.blocks)) {
        assert.deepEqual(blocks.map(row => oldColumns.map(i => row[i])), oldCloud.blocks[key])
      }
      assert.deepEqual(state.data.latest.frameworks, checked.current.frameworks)
      assert.deepEqual(state.data.latest.headline, checked.current.headline)
      const recentCharts = sections.flatMap(s => s.latest ?? [])
      assert.deepEqual(recentCharts.map(m => m.key), ['latency', 'cpu', 'memory', 'js', 'click', 'paint', 'resident', 'build', 'build-size', 'startup', 'edit'])
      for (const { key, unit, precision, values } of checked.current.metrics) {
        const chart = recentCharts.find(m => m.key === key)
        assert.equal(chart.unit, unit)
        assert.equal(chart.precision, precision)
        assert.deepEqual(chart.values, values)
      }
      for (const [metric, data, test, column, unit] of [
        ['cpu', latest.linux, 'html', 4, 'µs'], ['click', latest.mac, 'browser', 2, 'ms'],
        ['paint', latest.mac, 'warm', 1, 'ms'], ['resident', latest.mac, 'warm', 0, 'ms'],
        ['build-size', latest.mac, 'build', 1, 'MB'],
      ]) {
        const chart = recentCharts.find(m => m.key === metric)
        const testRows = data.tests.find(t => t.id === test).configurations
        const expected = Object.entries(testRows).filter(([id]) => !['previous', 'pages'].includes(id))
          .map(([id, row]) => ({
            id: id === 'router-node' ? 'router' : id, version: data.servers[id].version,
            value: median(row.rounds.map(round => round[column])),
          })).sort((a, b) => a.value - b.value)
        assert.deepEqual(chart.values, expected, metric)
        assert.equal(chart.unit, unit)
      }
      assert.deepEqual(recentCharts.find(m => m.key === 'startup').values, Object.entries(checked.current.launches)
        .filter(([id, row]) => !['prior', 'pages'].includes(id) && row.startup != null)
        .map(([id, row]) => ({id, version: row.version, value: row.startup})).sort((a,b) => a.value - b.value))
      const metrics = sections.flatMap(s => s.charts ?? [])
      const builds = report.sizes.find(panel => panel.id === 'darwin')
      const servers = report.cloud.registered.cells.find(cell => cell.key === 'all').servers
      const additional = {
        'build-size': builds.rows.map(row => ({ id: row.id, value: row.values.at(-1) / 1e6 })),
        'cloud-p50': servers.map(row => ({ id: row.id.replace('router-node', 'router'), value: row.p50 })),
        'cloud-p95': servers.map(row => ({ id: row.id.replace('router-node', 'router'), value: row.p95 }))
      }
      for (const [key, values] of Object.entries(additional)) {
        const chart = metrics.find(m => m.key === key)
        assert.deepEqual(chart.values, values.sort((a, b) => a.value - b.value), key)
        assert.equal(chart.unit, key === 'build-size' ? 'MB' : 'ms')
      }
      assert.deepEqual(metrics.map(m => m.key).sort(),
        [...initial.map(m => m.key), ...report.metrics.map(m => m.key), ...Object.keys(additional)].sort())
      checkCatalogCharts(metrics.filter(m => report.metrics.some(source => source.key === m.key)), false)
      assert.deepEqual(metrics.filter(m => m.key.startsWith('initial-')), initial)
      assert.equal(state.data.reduction, headline.reduction)
      const script = metrics.find(m => m.key === 'js')
      assert.match(script.detail, /first page load.*gzip/)
      assert.ok(document.includes(script.detail))
      assert.ok(sections.find(s => s.id === 'part-1').text.join(' ').includes(at32('linux').rounds + ' rounds'))
      assert.ok(sections.find(s => s.id === 'part-4').text.join(' ').includes(at32('shop').rounds + ' rounds'))
      assert.doesNotMatch(document.match(/<main\b[^>]*>(.*?)<\/main>/s)[1], /Compare workloads|Fresh HTML|Linux ARM64 VM/i)
      assert.ok(document.includes('<title>Benchmarks · Vessel</title>'))
      assert.doesNotMatch(document, /class="manual"|class="guideMenus"|benchmarkNav|role="tablist"/)
      assert.ok(document.indexOf('id="history"') > document.indexOf('id="methodology"'))
      const history = document.match(/<section id="history"[^>]*>(.*?)<\/section>/s)[1]
      assert.deepEqual([...history.matchAll(/href="([^"]+)"/g)].map(match => match[1]), studies.map(s => s.path))
      assert.equal(results, benchmarkMarkdown(state.data))
      for (const section of [...state.data.groups, ...sections])
        assert.equal(document.split('id="' + section.id + '"').length - 1, 1, section.id)
      assert.deepEqual(state.data.trials.studies, report.studies)
      for (const [, reduction] of reductions) assert.ok(document.includes(reduction.toFixed(1) + '%'))
      assert.doesNotMatch(document, excluded)
    }
    if (path === '/start') {
      assert.match(document, /rel="alternate" type="text\/markdown" href="\/start\.md"/)
      assert.ok(document.includes('aria-label="Read Quick start as Markdown"'))
      const markdownLink = document.match(/<a href="\/start\.md"[^>]*>(.*?)<\/a>/s)
      assert.equal(markdownLink?.[1].replace(/<[^>]+>/g, '').trim(), 'Markdown')
      assert.ok(document.includes('href="/data#load-and-action"'))
      assert.ok(startText.includes('https://vesseljs.com/data#load-and-action'))
      assert.ok(document.includes('<code>' + quickStart + '</code>'), path)
      const upgrade = state.data.sections.find(s => s.id === 'upgrade')
      const install = 'npm install --save-exact vessel-react@' + sdk.version
      assert.ok(upgrade.text.some(line => line.includes('`' + sdk.version + '`')), 'Show the expected version outside the scrollable command')
      assert.equal(upgrade.examples[0].source.split('\n')[0], install)
      assert.ok(document.includes('<code>' + install + '\n'), 'Show the pinned version in the upgrade command')
      assert.ok(document.includes('vessel-react'), 'Missing npm import on ' + path)
    }
    if (path === '/migration') {
      assert.equal(state.data.title, 'Migration')
      const { prompt } = state.data.sections[0]
      assert.ok(state.data.sections.every(s => !('frameworks' in s)))
      assert.doesNotMatch(document, /<select\b|aria-label="Current framework"/)
      assert.ok(prompt.includes('https://vesseljs.com/migration.md'))
      assert.match(prompt, /Detect the framework and router/i)
      assert.match(prompt, /\bone read-only route\b/i)
      for (const part of ['vessel-react', 'npm run check', 'npm run build']) assert.ok(prompt.includes(part), part)
      assert.ok(instructions.includes(prompt), 'The Markdown guide and clipboard prompt differ')
      const followUp = state.data.sections.find(s => s.id === 'continue').prompt
      assert.notEqual(followUp, prompt)
      assert.ok(instructions.includes(followUp))
      assert.match(document, /rel="alternate" type="text\/markdown" href="\/migration\.md"/)
      const notes = state.data.sections.find(s => s.id === 'frameworks')
      assert.equal(notes.title, 'Framework notes')
      assert.deepEqual(notes.topics.map(t => t.title), ['Next.js', 'React Router or Remix', 'TanStack Start', 'React SPA'])
      for (const { id, title } of notes.topics) {
        assert.ok(document.includes('id="' + id + '"'), id)
        assert.ok(instructions.includes(title), title)
      }
      const nextjs = notes.topics.find(t => t.id === 'nextjs')
      assert.equal(nextjs.title, 'Next.js')
      for (const part of ['[[...slug]]', 'route.ts', 'generateStaticParams()', '/routing#catch-all']) {
        assert.ok(nextjs.text.some(line => line.includes(part)), part)
        assert.ok(instructions.includes(part), part)
      }
      assert.ok(instructions.includes('https://vesseljs.com/routing#catch-all'))
      assert.doesNotMatch(instructions, /\]\(\//, 'Links must work outside the docs site')
      assert.ok(document.includes('href="/migration.md"'))
    }
    assert.ok(!document.includes('href="/docs'), 'Old docs link on ' + path)
    if (path === '/data') {
      const intro = state.data.sections[0]
      assert.equal(intro.id, 'load-and-action')
      assert.deepEqual(intro.comparison.rows.map(row => row.slice(0, 2)), [['GET /todos', 'load()'], ['POST /todos', 'action()']])
      assert.ok(document.includes('aria-label="Requests to /todos"'))
      assert.ok(document.includes('href="/record-picker.zip"'))
      assert.ok(document.includes('id="forms"'))
      const form = state.data.sections.find(section => section.id === 'forms')
      assert.equal(form.examples[0].file, 'app/preferences/page.tsx')
      assert.match(form.examples[0].source, /export function action\(/)
      assert.match(form.examples[0].source, /<form method="post">/)
      const upload = state.data.sections.find(section => section.id === 'uploads')
      assert.equal(upload.examples[0].file, 'app/upload/page.tsx')
      assert.match(upload.examples[0].source, /export const multipart = true/)
      assert.match(upload.examples[0].source, /encType="multipart\/form-data"/)
    }
    if (path === '/rendering') {
      assert.deepEqual(state.data.sections.map(s => s.id), ['direct', 'html', 'islands', 'full', 'streaming', 'inspect', 'budget'])
      assert.match(state.data.sections.find(s => s.id === 'streaming').examples[0].source, /export const stream = true/)
      assert.match(state.data.sections.find(s => s.id === 'islands').examples[0].source, /useHydrated\(\)/)
      assert.ok(document.includes('href="/benchmarks#delivery"'))
    }
    if (path === '/deployment') {
      assert.ok(document.includes('href="/vessel-static-export.zip" download'))
      assert.match(state.data.sections.find(s => s.id === 'vercel').text.join(' '), /regular server/)
      assert.ok(document.includes('VESSEL_STREAM_IDLE_TIMEOUT_MS'))
      assert.ok(document.includes('VESSEL_ACCESS_LOG=json'))
      assert.ok(document.includes('X-Vessel-Build'))
    }
    if (guide || path === '/benchmarks') {
      assert.ok(document.includes('rel="alternate" type="text/markdown" href="' + path + '.md"'))
      assert.ok(document.includes('href="' + path + '.md" type="text/markdown"'))
      if (guide && path !== '/start') assert.equal(markdownPages.get(path), guideMarkdown(state.data), path)
      for (const [, href] of document.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)) checkLink(path, href)
      const ids = [...document.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
      for (const { id } of state.data.sections ?? []) assert.equal(ids.filter(i => i === id).length, 1, path + '#' + id)
    }
    for (const url of [manifest.boot, state.index, ...state.route.modules, ...state.route.css]) {
      assert.ok(url.startsWith('/_bless/') && files.has(url), 'Missing client asset: ' + url)
    }
    for (const [, url] of document.matchAll(/(?:src|href)="(\/[^"#?]*)/g)) {
      assert.ok(files.has(url) || paths.includes(url), 'Broken link on ' + path + ': ' + url)
    }
  }
  for (const asset of manifest.assets) {
    const response = await get(asset.path)
    assert.equal(response.status, 200, asset.path)
    const body = Buffer.from(await response.arrayBuffer())
    assert.ok(body.equals(readFileSync(join(build, asset.file))), asset.path)
    assert.ok(!body.includes(archiveRoot), 'Listed report archive in ' + asset.path)
    if (asset.path.endsWith('.js')) {
      assert.ok(!body.includes(released.sdk.integrity), 'Bundled delivery observations')
      assert.ok(!body.includes(supplement.packages[1].framework.integrity), 'Bundled second release observations')
      assert.ok(!body.includes(earlier.mac.packages[1].framework.integrity), 'Bundled third release observations')
      assert.ok(!body.includes(latestLocal.packages[1].framework.integrity), 'Bundled latest release observations')
    }
    if (asset.path.endsWith('.css')) {
      for (const [, url] of body.toString().matchAll(/url\(["']?(\/[^)"']+)/g)) {
        assert.ok(files.has(url), 'Missing CSS resource: ' + url)
      }
    }
  }
  const download = await get('/' + starter.file)
  assert.equal(download.status, 200)
  const archive = Buffer.from(await download.arrayBuffer())
  assert.equal(createHash('sha256').update(archive).digest('hex'), starter.sha256)
  assert.ok(archive.equals(readFileSync(join(root, 'artifacts', starter.file))))
  for (const path of ['/unknown', '/.vessel/build/manifest.json', '/.bless/build/manifest.json', '/manifest.json', '/requests.json',
    '/benchmarks/alpha-99', '/benchmarks/unknown', '/studies/private.json',
    archiveRoot + '/README.md', archiveRoot + '/evidence/linux.ndjson', archiveRoot + '/verify-claims.mjs',
    '/' + manifest.routes[0].server[0], '/app/page.tsx', '/package.json']) {
    for (const accept of ['text/html', navigation]) assert.equal((await get(path, accept)).status, 404, path)
  }
  console.log('Verified ' + paths.length + ' HTML/JSON pairs, ' + manifest.assets.length +
    ' assets including the pinned starter, and the private file exclusions')
  if (process.argv.includes('--browser')) {
    const { checkBrowser } = await import('./docs-browser.mjs')
    await checkBrowser(origin, paths, manifest.boot)
  }
} finally {
  await server[Symbol.asyncDispose]()
}
