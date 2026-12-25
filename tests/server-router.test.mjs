import test from 'node:test'
import assert from 'node:assert/strict'
import { pathname, router, serverRouter } from '../packages/blessjs/src/match.mjs'
import { byPrecedence } from '../packages/blessjs/src/routes.mjs'

const sections = Array.from({ length: 40 }, (_, i) => 'section-' + i)
const routes = sections.flatMap(section => [
  { pattern: '/shop/[store]/' + section + '/[item]' },
  { pattern: '/shop/[store]/' + section + '/[...path]' },
  { pattern: '/[region]/' + section + '/[id]' }
])

test('server lookup agrees with the browser across literal, dynamic and catch-all routes', () => {
  const entries = [...routes,
    { pattern: '/shop/paris/section-7/new' }, { pattern: '/[region]/[...parts]' },
    { pattern: '/[...all]' }, { pattern: '/hidden/[id]', special: 'error' }
  ].sort(byPrecedence)
  const targets = ['/', '/hidden/item', '/_bless', '/_bless/private', '/shop/paris/section-7/new',
    '/other/one/two', '/shop/other/section-0', '/shop/other/section-0/x']
  for (const section of sections) targets.push('/us/' + section + '/41',
    '/shop/paris/' + section + '/caf%C3%A9/?query=true', '/shop/tokyo/' + section + '/a/%252F')
  for (const manifest of [entries, entries.toReversed()]) {
    const expected = router(manifest), match = serverRouter(manifest)
    for (const target of targets) {
      const path = pathname(target)
      assert.deepEqual(match(path), expected(path), path)
    }
  }
})

test('an earlier match in a later bucket wins and requests own their parameters', () => {
  const first = { pattern: '/[region]/featured/[...parts]' }
  const match = serverRouter([{ pattern: '/us/[id]' }, first, { pattern: '/us/[...rest]' }, ...routes])
  const result = match('/us/featured/one/two')
  assert.equal(result.route, first)
  assert.equal(Object.getPrototypeOf(result.params), null)
  result.params.parts.pop()
  assert.deepEqual(match('/us/featured/one/two').params.parts, ['one', 'two'])
  assert.equal(match('/us/featured').route.pattern, '/us/[id]')
  assert.equal(match('/us'), null)
  assert.equal(match('/missing/section-3'), null)
})
