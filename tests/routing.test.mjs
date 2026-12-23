import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { discover } from '../packages/blessjs/src/routes.mjs'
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

test('reject same-shaped routes with locations and a repair', t => {
  const root = fixture(t, ['app/[slug]/page.tsx', 'app/[id]/route.ts'])
  assert.throws(() => discover(root), /app\/\[id\]\/route.ts and app\/\[slug\]\/page.tsx.*different literal/)
  assert.throws(() => discover(fixture(t,['app/[a]/[a]/page.tsx'])), /Duplicate parameter/)
  assert.throws(() => discover(fixture(t,['app/_bless/page.tsx'])), /reserved/)
  assert.throws(() => discover(fixture(t,['app/[...slug]/page.tsx'])), /Invalid segment/)
  assert.throws(() => discover(fixture(t,['app/photo/page.tsx','public/photo'])), /Ambiguous/)
})

test('public symlinks are never followed', t => {
  const root = fixture(t, ['app/page.tsx', 'public/ordinary.txt'])
  symlinkSync('../app/page.tsx', join(root, 'public', 'unsafe'))
  assert.throws(() => discover(root), /symlink/)
})
