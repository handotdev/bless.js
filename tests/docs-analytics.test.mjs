import assert from 'node:assert/strict'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import { buildSync } from 'esbuild'
import { landingAnalytics } from '../examples/docs/lib/analytics.server.ts'

const config = { token: 'phc_fixture', host: 'https://us.i.posthog.com' }
const env = { VERCEL_ENV: 'production', PUBLIC_POSTHOG_PROJECT_TOKEN: config.token, PUBLIC_POSTHOG_HOST: config.host }

test('the landing page only exposes a public project token and its PostHog host in production', () => {
  assert.deepEqual(landingAnalytics({ ...env, PRIVATE_KEY: 'private' }), config)
  assert.equal(landingAnalytics({ ...env, VERCEL_ENV: 'preview' }), null)
  assert.equal(landingAnalytics({ VERCEL_ENV: 'production' }), null)
  assert.throws(() => landingAnalytics({ ...env, PUBLIC_POSTHOG_PROJECT_TOKEN: 'phx_private' }))
  assert.throws(() => landingAnalytics({ ...env, PUBLIC_POSTHOG_HOST: config.host + '.example.org' }))
})

test('analytics loads once on the public homepage and excludes guide events and opted-out visitors', () => {
  const { outputFiles } = buildSync({
    entryPoints: ['examples/docs/lib/analytics.ts'], bundle: true, write: false, globalName: 'analytics'
  })
  const scripts = []
  const document = {
    createElement: () => ({}),
    getElementById: id => scripts.find(s => s.id === id),
    head: { append: script => scripts.push(script) }
  }
  const location = { origin: 'http://localhost:3100', pathname: '/' }
  const navigator = {}
  let settings
  const window = { posthog: { init(token, options) { assert.equal(token, config.token); settings = options } } }
  const start = runInNewContext(outputFiles[0].text + '\nanalytics.startLandingAnalytics', { document, location, navigator, window })
  start(config)
  location.origin = 'https://vesseljs.com'
  start(null)
  navigator.doNotTrack = '1'
  start(config)
  navigator.doNotTrack = '0'
  navigator.globalPrivacyControl = true
  start(config)
  navigator.globalPrivacyControl = false
  location.pathname = '/start'
  start(config)
  assert.equal(scripts.length, 0)
  location.pathname = '/'
  start(config)
  start(config)
  assert.equal(scripts.length, 1)
  assert.equal(scripts[0].src, 'https://us-assets.i.posthog.com/static/array.js')
  scripts[0].onload()
  assert.equal(settings.api_host, config.host)
  assert.equal(settings.capture_pageview, 'history_change')
  assert.equal(settings.disable_session_recording, true)
  const view = { properties: { $pathname: '/' } }
  assert.equal(settings.before_send(view), view)
  location.pathname = '/routing'
  assert.equal(settings.before_send({}), null)
  assert.equal(settings.before_send({ properties: { $pathname: '/start' } }), null)
})
