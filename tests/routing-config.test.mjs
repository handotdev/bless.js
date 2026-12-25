import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathname } from '../packages/blessjs/src/match.mjs'
import { prepareRouting, readRouting, routeRedirect } from '../packages/blessjs/src/routing-config.mjs'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'vessel-routing-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const file = join(root, 'vessel.config.json')
  const configure = config => {
    writeFileSync(file, JSON.stringify(config))
    return readRouting(root)
  }
  return { root, file, configure }
}
const request = (config, target) => routeRedirect(config, target, pathname(target))

test('indexed redirects preserve declaration order, chain checks and raw queries', t => {
  const { configure } = fixture(t)
  const literals = Array.from({ length: 40 }, (_, i) => ({
    source: '/old/book-' + i, destination: '/books/' + i
  }))
  const dynamic = literals.map(({ source }) => ({
    source: '/store/:region' + source + '/:id*', destination: '/items/:region/:id*'
  }))
  const mixed = [
    { source: '/', destination: '/home' },
    { source: '/old/:name', destination: '/archive/:name?ref=list#top', permanent: true },
    ...literals, ...dynamic,
    { source: '/:section/uk/old/book-39/:rest*', destination: '/parts/:section/:rest*' },
    { source: '/again', destination: '/cycle/x' },
    { source: '/cycle/[id]', destination: '/again' }
  ]
  const targets = ['/', '/?x', '/new', '/again', '/cycle/a', '/_bless/data', '/old/%2f', '/old/one%3Ftwo?q=1',
    ...literals.flatMap(({ source }) => [source, source + '/?a=1&a=2', '/store/uk' + source + '/caf%C3%A9/b?q=+'])]
  for (const redirects of [literals, dynamic, mixed, mixed.toReversed()]) {
    const manifest = configure({ redirects, trailingSlash: 'never' })
    const compiled = prepareRouting(JSON.parse(JSON.stringify(manifest)))
    assert.equal(typeof compiled.match, 'function')
    for (const target of targets) assert.deepEqual(request(compiled, target), request(manifest, target), target)
  }
  const routing = prepareRouting(configure({ redirects: mixed }))
  assert.deepEqual(request(routing, '/old/book-39?a=2'), { status: 308, location: '/archive/book-39?ref=list&a=2#top' })
  assert.equal(request(routing, '/again'), null)
  assert.equal(request(prepareRouting(configure({ redirects: mixed.toReversed() })), '/old/book-39').location, '/books/39')
})

test('routing config is optional, JSON serializable and normalized for the manifest', t => {
  const { root, configure } = fixture(t)
  assert.equal(readRouting(root), undefined)
  assert.equal(request(undefined, '/old/'), null)
  assert.equal(configure({}), undefined, 'An empty config keeps native routing unchanged')
  const config = configure({ redirects: [{ source: '/old/:id/', destination: '/new/:id' }] })
  assert.deepEqual(config, JSON.parse(JSON.stringify(config)))
  assert.deepEqual(config.redirects, [{ source: '/old/[id]', destination: '/new/[id]', permanent: false }])
  assert.deepEqual(request(config, '/old/x/'), { status: 307, location: '/new/x' })
  assert.equal(request(config, '/old/x/y'), null)
  assert.equal(request(config, '/old'), null)
})

test('redirects run in declaration order before slash policy, with raw query before fragment', t => {
  const config = fixture(t).configure({ trailingSlash: 'always', redirects: [
    { source: '/interviews/', destination: '/#interviews', permanent: true },
    { source: '/old/special', destination: '/featured' },
    { source: '/old/[slug]', destination: '/posts/[slug]?from=old#top', permanent: true },
    { source: '/go/[id]', destination: 'https://example.org:8443/search?q=[id]#bio' },
    { source: '/root', destination: 'http://[::1]:9000/' },
  ] })
  assert.deepEqual(request(config, '/interviews?x=&x=two+words'), { status: 308, location: '/?x=&x=two+words#interviews' })
  assert.deepEqual(request(config, '/old/special/'), { status: 307, location: '/featured' })
  assert.deepEqual(request(config, '/old/caf%C3%A9%3F%23/?a=%2f&b=+'),
    { status: 308, location: '/posts/caf%C3%A9%3F%23?from=old&a=%2f&b=+#top' })
  assert.deepEqual(request(config, '/go/a%26b?tag=x'), { status: 307, location: 'https://example.org:8443/search?q=a%26b&tag=x#bio' })
  assert.deepEqual(request(config, '/root'), { status: 307, location: 'http://[::1]:9000/' })
})

test('terminal catch-alls require at least one segment and interpolate segments separately', t => {
  const config = fixture(t).configure({ redirects: [
    { source: '/old/[lang]/[...path]', destination: '/docs/[lang]/[...path]' },
    { source: '/files/:path*', destination: 'https://example.org/static/:path*' },
  ] })
  assert.equal(request(config, '/old/en/'), null)
  assert.deepEqual(request(config, '/old/en/one'), { status: 307, location: '/docs/en/one' })
  assert.deepEqual(request(config, '/old/zh/%E4%BD%A0/%25+%23%3F/'),
    { status: 307, location: '/docs/zh/%E4%BD%A0/%25%2B%23%3F' })
  assert.deepEqual(request(config, '/files/a/b.svg?v=1'), { status: 307, location: 'https://example.org/static/a/b.svg?v=1' })
})

test('slash canonicalization preserves raw path and query, and removes slashes from file URLs', t => {
  const { configure } = fixture(t)
  const always = configure({ trailingSlash: 'always' })
  const never = configure({ trailingSlash: 'never' })
  const ignore = configure({ trailingSlash: 'ignore' })
  assert.deepEqual(request(always, '/%41%23%3F?q=/'), { status: 308, location: '/%41%23%3F/?q=/' })
  assert.deepEqual(request(always, '/v2.1/docs'), { status: 308, location: '/v2.1/docs/' })
  assert.deepEqual(request(always, '/rss.xml/?x'), { status: 308, location: '/rss.xml?x' })
  assert.deepEqual(request(never, '/about/?q=/'), { status: 308, location: '/about?q=/' })
  for (const path of ['/', '/?x', '/about/', '/logo.png', '/favicon%2Eico', '/_bless', '/_bless/dev', '/_bless/a.js/'])
    assert.equal(request(always, path), null, path)
  for (const path of ['/about', '/', '/_bless/', '/_bless/chunk.js/']) assert.equal(request(never, path), null, path)
  for (const path of ['/about', '/about/', '/api.json/']) assert.equal(request(ignore, path), null, path)
})

test('cycles, self-redirects and recursive expansion cannot send the client into a loop', t => {
  const config = fixture(t).configure({ redirects: [
    { source: '/a/[key]', destination: '/b/[key]' },
    { source: '/b/[key]', destination: '/a/[key]/?again' },
    { source: '/self', destination: '/self#top' },
    { source: '/infinite/[...path]', destination: '/infinite/more/[...path]' },
    { source: '/archive/[slug]', destination: '/archive/current' },
    { source: '/first', destination: '/second' },
    { source: '/second', destination: '/finish' },
  ] })
  for (const path of ['/a/abc', '/b/abc', '/self', '/infinite/start']) assert.equal(request(config, path), null)
  assert.deepEqual(request(config, '/first'), { status: 307, location: '/second' })
  assert.deepEqual(request(config, '/archive/old'), { status: 307, location: '/archive/current' })
  assert.equal(request(config, '/archive/current'), null)
})

test('invalid config is diagnosed at read time and cannot follow a symlink', t => {
  const { file, root, configure } = fixture(t)
  symlinkSync('missing', file)
  assert.throws(() => readRouting(root), /symlink/)
  rmSync(file)
  writeFileSync(file, '{')
  assert.throws(() => readRouting(root), /vessel\.config\.json.*JSON/)
  for (const value of [[], null, true, { redirect: [] }, { trailingSlash: true }, { trailingSlash: null },
    { trailingSlash: 'sometimes' }, { redirects: {} }, { redirects: null }, { redirects: [null] },
    { redirects: [{ source: '/a', destination: '/b', permanent: 1 }] },
    { redirects: [{ source: '/a', destination: '/b', status: 302 }] },
    { redirects: [{ source: '/[id]', destination: '/a' }, { source: '/:name', destination: '/b' }] }])
    assert.throws(() => configure(value), /vessel\.config\.json/, JSON.stringify(value))
  for (const source of [1, '', 'old', '/_bless', '/_bless/dev', '//a', '/a//', '/a?query', '/a#b',
    '/a/..', '/[]', '/[id]/[id]', '/[x]/[...x]', '/[...slug]/tail', '/[bad-name]'])
    assert.throws(() => configure({ redirects: [{ source, destination: '/new' }] }), /redirects\[0\]\.source/, String(source))
})

test('redirects never use request data for the origin or allow traversal or response splitting', t => {
  const { configure } = fixture(t)
  for (const destination of [null, '', 'relative', '//evil.test', '/\\evil.test', '/%5cevil', '/%2fexample.org',
    'javascript:alert(1)', 'data:,hi', 'https:////evil', 'https://[slug].example.org/', 'https://:slug/',
    'https://user:pw@example.org', 'http://example.org:98765', '/a/../b', '/%2e%2e/secret', '/_bless/dev',
    'https://example.org/../../a', '/a\r\nBad:1', '/a?x=%0D%0A', '/bad/[other]', '/[slug', '/foo%'])
    assert.throws(() => configure({ redirects: [{ source: '/old/[slug]', destination }] }), /redirects\[0\]\.destination/, String(destination))
  const config = configure({ redirects: [{ source: '/old/[...slug]', destination: '/[...slug]' }] })
  for (const target of ['/old/%2Fexample.com', '/old/../else', '/old/%5cevil', '/old/_bless/dev',
    '/old/x?y=%0a%0d', '/old/x?\r\nBad:1', '/old/x/%00', '/old/%2E%2e/here'])
    assert.equal(request(config, target), null, target)
  assert.deepEqual(request(config, '/old/https:%3F/a?url=//example.org'), { status: 307, location: '/https%3A%3F/a?url=//example.org' })
  const repeated = configure({ redirects: [{ source: '/mirror/[id]', destination: '/copy/[id]/[id]' }] })
  assert.equal(request(repeated, '/mirror/' + 'x'.repeat(4200)), null)
})
