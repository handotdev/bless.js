// Keep every code listing tied to a built file and the comparison tied to
// an audited run. Default to the saved selection on subsequent checks.
import { readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { generate } from '../bench/fixture.mjs'
import { listing } from './docs-fixture.mjs'
import { responseChart } from './response-chart.mjs'
import { migrationSections } from '../examples/docs/lib/migration.ts'
const read = path=>readFileSync(path,'utf8')
const get = path=>JSON.parse(read(path))
const root = 'examples/docs/lib/'
const file = root+'numbers.json'
const write = process.argv.includes('--write')
// Keep the download usable without access to the source repository.
const archive = 'examples/docs/public/vessel-static-export.zip'
const template = 'tools/npm/template/'
const members = ['scripts/export.mjs', 'vercel.json']
if (write) {
  const bytes = execFileSync('zip', ['-Xq', '-', ...members], { cwd:template })
  writeFileSync(archive, bytes)
}
assert.deepEqual(execFileSync('unzip', ['-Z1', archive], {encoding:'utf8'}).trim().split('\n'), members)
for (const member of members) {
  assert.deepEqual(execFileSync('unzip', ['-p', archive, member]), readFileSync(template + member), 'Static export download drift in ' + member)
}
const label = process.argv.find(a=>a.startsWith('--run='))?.slice(6) || (existsSync(file) ? get(file).run : 'alpha-baseline')
assert.match(label,/^[a-zA-Z0-9_-]+$/)
const comparison = get('evidence/bench/'+label+'/summary.json')
const release = get('evidence/bench/'+label+'/run.json')
assert.equal(release.status,'checked')
assert.equal(release.audit.errors,0)
assert.equal(release.config.trials,5)
const trials={
  run:label, rounds:release.config.trials, count:release.config.samples, warmup:release.config.warmup,
  series:release.http.map(r=>({
    engine:r.engine, load:r.workload, clients:r.concurrency, round:r.index+1,
    first:r.ttfb.p95, median:r.ttfb.p50, tail:r.ttfb.p99, end:r.complete.p95,
    rate:r.okPerSecond, cpu:1000*r.cost.cpuMs/r.count, rss:r.cost.rssMiB
  }))
}
for(const item of comparison.http){
  const group=trials.series.filter(r=>r.engine===item.engine&&r.load===item.workload&&r.clients===item.concurrency)
  assert.deepEqual(group.map(r=>r.round).sort(),[1,2,3,4,5])
  assert.equal(group.map(r=>r.first).sort((a,b)=>a-b)[2],item.ttfb.p95.median)
}
const rows = []
const pick = (items,engine) => items.find(x=>x.engine===engine)
const fmt = (value,digits=0) => Number(value).toFixed(digits)
function compare(title,description) { rows.push([title,...['blood','node','next'].map(description)]) }
compare('Dev to first click',e=>fmt(pick(comparison.dev,e).interactive.median)+' ms')
compare('Edit to repaint',e=>fmt(pick(comparison.dev,e).edit.median,1)+' ms')
compare('100 pages · clean build',e=>fmt(pick(comparison.build.filter(b=>b.cold),e==='next'?e:'bless').ms.median/1000,2)+' s')
for(const n of [1,32]) {
  const items = comparison.http.filter(b=>b.workload==='ssr' && b.concurrency===n)
  compare('Fresh SSR · p95 · '+n+(n===1?' client':' clients'),e=>fmt(pick(items,e).ttfb.p95.median,3)+' ms')
}
compare('Initial JS · gzip',e=>fmt(pick(comparison.browser.filter(b=>b.slug==='blue-hour'),e).js.median/1024,1)+' KiB')
const metrics = {run:label,rows,note:'Apple M4 Pro · 100 pages · Next.js 16.5.3 · '+label+
  '. Median of five trials, 25 edits per engine. SSR measures time to first byte on loopback. JS counts external scripts on Blue Hour. See the method for other costs.'}
const report = read('BENCHMARKS.md')
const benchmarks = get('examples/docs/public/benchmarks.json')
for (const mobile of [false, true]) {
  const chart = responseChart(benchmarks, mobile)
  const path = mobile ? 'docs/response-time-mobile.svg' : 'docs/response-time.svg'
  if (write) writeFileSync(path, chart.svg)
  assert.equal(read(path), chart.svg, 'Refresh the benchmark chart with node tools/docs-sync.mjs --write')
  assert.ok(report.includes(path) && report.includes('alt="' + chart.alt + '"'), 'Keep the benchmark chart description in sync')
  assert.ok(report.includes('**' + chart.median + '**'), 'Update the reported response time alongside the chart')
}
assert.ok(report.includes('`' + benchmarks.frameworks.vessel.version + '`'), 'Name the Vessel version used for the benchmark')
const guide = read('START-HERE.md')
const hello = listing(guide, 'app/hello/[name]/page.tsx')
const staticParams = listing(guide, 'app/hello/[name]/page.tsx', 'ts')
assert.ok(read('tools/npm/app.md').includes(staticParams), 'Keep prerendering in sync with the app guide')
const crate = listing(guide, 'app/crate/page.tsx')
const routing = listing(guide, 'vessel.config.json')
assert.equal(hello, read('examples/docs/samples/hello.tsx').trimEnd())
assert.equal(crate, read('examples/docs/samples/crate.tsx').trimEnd())
assert.equal(routing, read('examples/docs/samples/vessel.config.json').trimEnd())
// The site and the benchmark fixture still build against the archived workspace SDK.
const publishedSource = source => source.trimEnd().replaceAll('from "blessjs"', 'from "vessel-react"')
const published = path => publishedSource(read(path))
// Read the actual generated route. The benchmark fixture itself is pinned
// byte for byte in the retained production reports.
function recordPage(engine) {
  const app = mkdtempSync(join(tmpdir(), 'vessel-docs-record-'))
  try {
    generate(engine, 3, app)
    return read(join(app, 'app/records/[slug]/page.tsx'))
  } finally {
    rmSync(app, { recursive: true, force: true })
  }
}
// Keep the walkthrough in sync with the snippets the packaged starter tests compile.
function sdkExample(section, language, index = 1) {
  const source = read('tools/npm/framework.md').split('## ' + section + '\n')[1]?.split('\n## ')[0]
  const code = source?.split('```' + language + '\n')[index]?.split('```')[0].trimEnd()
  assert.ok(code, 'Missing ' + language + ' example in ' + section)
  return code
}
const delivery = 'Pages that need no browser JavaScript'
const snippets = {
  preferences:sdkExample('Save a preference with a form','tsx'),
  plain:sdkExample(delivery,'tsx'),
  vote:sdkExample(delivery,'tsx',2),
  budget:sdkExample(delivery,'json'),
  nextRecord:recordPage('next').trimEnd(),
  vesselRecord:publishedSource(recordPage('bless')),
  player:published('examples/docs/app/listen/page.tsx'),
  weather:listing(guide,'app/weather/[city]/page.tsx'),api:listing(guide,'app/api/records/route.ts'),
  hello,page:published('tests/fixture/app/page.tsx'),
  catchAll:listing(guide,'app/docs/[...slug]/page.tsx'),
  routing,crate,
  catalog:read('examples/docs/samples/catalog.server.ts').trimEnd(),
  record:read('examples/docs/samples/record.tsx').trimEnd()
}
for (const [name,data] of Object.entries({'numbers.json':metrics,'trials.json':trials,'snippets.json':snippets})) {
  if (write) writeFileSync(root+name,JSON.stringify(data,null,2)+'\n')
  assert.deepEqual(get(root+name),data,'Documentation drift in '+name+'. Run node tools/docs-sync.mjs --write after verifying the source.')
}
// The Markdown handoff must work outside the site, without a browser or JavaScript.
const blocks = ['# Migrate a React app to Vessel', '[Interactive guide](https://vesseljs.com/migration)']
const absoluteLinks = line => line.replaceAll('](/', '](https://vesseljs.com/').replaceAll('](#', '](https://vesseljs.com/migration#')
for (const section of migrationSections(snippets)) {
  if (section.id === 'agent') {
    blocks.push('## Migration prompt', '```text\n' + section.prompt + '\n```')
    continue
  }
  blocks.push('## ' + section.title, ...section.text.map(absoluteLinks))
  for (const topic of section.topics ?? []) blocks.push('### ' + topic.title, ...topic.text.map(absoluteLinks))
  if (section.prompt) blocks.push('```text\n' + section.prompt + '\n```')
  for (const example of section.examples ?? []) {
    if (!example.terminal) blocks.push('### ' + example.file)
    blocks.push('```' + (example.terminal ? 'sh' : 'tsx') + '\n' + example.source + '\n```')
  }
}
const migration = 'examples/docs/public/migration.md'
const markdown = blocks.join('\n\n') + '\n'
if (write) writeFileSync(migration, markdown)
assert.equal(read(migration), markdown, 'Regenerate migration.md with node tools/docs-sync.mjs --write')
console.log('  ✓ Source listings, migration guide, setup examples and measured numbers match '+label)
