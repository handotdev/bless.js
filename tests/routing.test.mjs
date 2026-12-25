import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { discover } from '../packages/blessjs/src/routes.mjs'
import { writeNativeRoutes } from '../packages/blessjs/src/manifest.mjs'
import { pathname, router } from '../packages/blessjs/src/match.mjs'
import { partition, navigationIndex } from '../packages/blessjs/src/nav-index.mjs'

test('deferred route sections preserve precedence, public files and parameter fallbacks',async()=>{
  const entries=['/','/api/check','/releases/poster.svg','/releases/new','/releases/[type]/[id]','/[artist]/[slug]','/[artist]']
    .map(pattern=>({pattern}))
  const emitted=[]
  const main=partition(entries,body=>{emitted.push(body);return String(emitted.length)},30)
  assert.equal(emitted.length,1)
  assert.equal(main.find(e=>e.prefix)?.prefix,'releases')
  let calls=0
  const find=navigationIndex(main,async url=>{ calls++; return JSON.parse(emitted[Number(url)-1]) })
  const full=router(entries)
  assert.deepEqual(await find('/api/check'),full('/api/check'))
  assert.equal(calls,0)
  await Promise.all(['/releases/new','/releases','/releases/poster.svg','/releases/unknown','/releases/vinyl/7',
    '/releases/unknown/a/b','/another/one','/','/_bless/private'].map(async path=>assert.deepEqual(await find(path),full(path))))
  assert.equal(calls,1)
  let retry=true
  const flaky=navigationIndex(main,async()=>{if(retry){retry=false;throw Error()};return JSON.parse(emitted[0])})
  assert.equal(await flaky('/releases/new'),undefined)
  assert.deepEqual(await flaky('/releases/new'),full('/releases/new'))
})

function fixture(t, files) {
  mkdirSync('.work', { recursive: true })
  const root = mkdtempSync(join(process.cwd(), '.work/routes-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const name of files) {
    mkdirSync(dirname(join(root, name)), { recursive: true })
    writeFileSync(join(root, name), '')
  }
  return root
}

test('decode once, retain case and plus, accept a single trailing slash and ignore search', () => {
  assert.equal(pathname('/records/%62lue-hour/?q=/'), '/records/blue-hour')
  assert.equal(pathname('/%252F'), '/%2F')
  assert.equal(pathname('/caf%C3%A9+A'), '/café+A')
  assert.equal(pathname('/?q=/'), '/')
  for (const bad of ['', 'a', '//', '/a//', '/a/.', '/%2e%2E/a', '/%2f', '/%5C', '/%', '/%g0', '/%00', '/%ff', '/#x'])
    assert.equal(pathname(bad), null, bad)
})

test('deterministic matching, leftmost literal precedence, layout order, shared shape', t => {
  const root = fixture(t, ['app/layout.tsx','app/records/layout.tsx','app/records/[slug]/page.tsx',
    'app/records/new/page.tsx','app/page.tsx','app/api/records/route.ts','app/[a]/foo/page.tsx',
    'app/[a]/[b]/page.tsx','app/[a]/page.tsx','public/mark.svg'])
  const manifest = discover(root)
  assert.deepEqual(discover(root), manifest)
  const match = router(manifest.routes)
  assert.equal(match('/records/new').route.file, 'app/records/new/page.tsx')
  assert.equal(match('/records/foo').params.slug, 'foo')
  assert.deepEqual(match('/records/echo').route.layouts, ['app/layout.tsx','app/records/layout.tsx'])
  assert.equal(match('/other/foo').route.pattern, '/[a]/foo')
  assert.equal(match('/api/records').route.kind, 'api')
  assert.equal(match('/').route.pattern, '/')
  assert.equal(match('/_bless/a.js'), null)
  assert.equal(match('/one/two/three'), null)
  assert.deepEqual(manifest.publicFiles, [{path:'/mark.svg',file:'public/mark.svg'}])
})

test('catch-alls collect one or more decoded segments, after literal and single matches', async t => {
  const { routes } = discover(fixture(t, [
    'app/docs/layout.tsx', 'app/docs/[...path]/page.tsx', 'app/docs/[id]/page.tsx',
    'app/docs/new/page.tsx', 'app/[a]/[b]/[c]/page.tsx', 'app/[...rest]/page.tsx',
    'app/files/[bucket]/[...key]/route.ts'
  ]))
  const match = router(routes)
  assert.equal(match('/docs/new').route.pattern, '/docs/new')
  assert.equal(match('/docs/chapter').params.id, 'chapter')
  const path = pathname('/docs/caf%C3%A9/%252F/?page=1')
  assert.deepEqual(match(path).params.path, ['café','%2F'])
  assert.deepEqual(match(path).route.layouts, ['app/docs/layout.tsx'])
  assert.deepEqual(match('/docs').params.rest, ['docs'])
  assert.equal(match('/files/music/a/b').route.kind, 'api')
  assert.deepEqual({ ...match('/files/music/a/b').params }, { bucket:'music', key:['a','b'] })
  assert.deepEqual(match('/files/music/a').params.key, ['a'])
  assert.equal(match('/'), null)
  assert.equal(match('/_bless/private'), null)
  const sections = []
  const main = partition(routes, body => String(sections.push(JSON.parse(body))), 1)
  const find = navigationIndex(main, async url => sections[Number(url) - 1])
  for (const url of ['/docs/new',path,'/docs','/files/music/a','/files/music/a/b','/other/start','/'])
    assert.deepEqual(await find(url), match(url))
})

test('root status pages use the root layout and cannot be requested directly', t => {
  const root = fixture(t, ['app/404.tsx','app/error.tsx','app/layout.tsx','app/docs/layout.tsx',
    'app/docs/404.tsx','app/docs/error.tsx','app/docs/page.tsx'])
  const { routes } = discover(root)
  const match = router(routes)
  assert.equal(routes.length, 3)
  for (const special of ['404','error']) {
    const route = routes.find(r => r.special === special)
    assert.equal(route.kind, 'page')
    assert.equal(route.file, 'app/' + special + '.tsx')
    assert.equal(route.pattern, '/_bless/' + special)
    assert.deepEqual(route.layouts, ['app/layout.tsx'])
    assert.equal(match(route.pattern), null)
    assert.equal(match('/' + special), null)
  }
  const table = join(root, 'routes.tsv')
  writeNativeRoutes(table, root, { routes, assets:[] })
  const text = readFileSync(table, 'utf8')
  assert.doesNotMatch(text, /\/_bless\/(404|error)/)
  assert.match(text, /^__router\tpage\t\/$/m)
  assert.match(text, /^__router\tpage\t\/\[\.\.\.path\]$/m)
})

test('native listeners forward competing dynamic routes and configured public paths', t => {
  const root = fixture(t, ['app/page.tsx','app/docs/[...parts]/page.tsx','app/[a]/[b]/[c]/route.ts'])
  const { routes } = discover(root)
  const table = join(root, 'routes.tsv')
  const assets = [{ path:'/logo', file:'public/logo', kind:'public', bytes:1, type:'image/svg+xml', cache:'no-cache' }]
  writeNativeRoutes(table, root, { routes, assets })
  const lines = readFileSync(table, 'utf8').trim().split('\n').map(line => line.split('\t'))
  assert.deepEqual(lines.filter(line => line[2] === '/'), [[routes[0].id,'page','/']])
  assert.ok(lines.some(([id,kind]) => id === '__router' && kind === 'api'))
  assert.equal(lines.find(line => line[2] === '/logo').length, 6)
  const depths = new Set(lines.filter(([id]) => id === '__router').map(line => line[2].split('/').length - 1))
  for (let i = 1; i <= 128; i++) assert.ok(depths.has(i))

  writeNativeRoutes(table, root, { routes:[routes[0]], assets, routing:{ trailingSlash:'always', redirects:[] } })
  const configured = readFileSync(table, 'utf8')
  assert.match(configured, /^__public\tpublic\t\/logo$/m)
  assert.match(configured, /^__router\tpage\t/m)
  writeNativeRoutes(table, root, { routes:[routes[0]], assets })
  assert.doesNotMatch(readFileSync(table, 'utf8'), /__router/)
})

test('reject same-shaped routes with locations and a repair', t => {
  const root = fixture(t, ['app/[slug]/page.tsx', 'app/[id]/route.ts'])
  assert.throws(() => discover(root), /app\/\[id\]\/route.ts and app\/\[slug\]\/page.tsx.*different literal/)
  assert.throws(() => discover(fixture(t,['app/[a]/[a]/page.tsx'])), /Duplicate parameter/)
  assert.throws(() => discover(fixture(t,['app/_bless/page.tsx'])), /reserved/)
  assert.throws(() => discover(fixture(t,['app/[...slug]/more/page.tsx'])), /last segment/)
  assert.throws(() => discover(fixture(t,['app/[...slug]/page.tsx','app/[...id]/route.ts'])), /Ambiguous/)
  assert.throws(() => discover(fixture(t,['app/[id]/[...id]/page.tsx'])), /Duplicate parameter/)
  for (const segment of ['[...]','[...1bad]','[[...slug]]','[....slug]','[...bad-name]'])
    assert.throws(() => discover(fixture(t,['app/' + segment + '/page.tsx'])), /Invalid segment/)
  assert.throws(() => discover(fixture(t,['app/photo/page.tsx','public/photo'])), /Ambiguous/)
})

test('public symlinks are never followed', t => {
  const root = fixture(t, ['app/page.tsx', 'public/ordinary.txt'])
  symlinkSync('../app/page.tsx', join(root, 'public', 'unsafe'))
  assert.throws(() => discover(root), /symlink/)
})
