// Only the disposable npm smoke app contains these routes. Exercise each
// production transport with the same traffic and the same loader policy.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// The trusted origin is a deployment setting. The actual server listens on
// a local HTTP port, and the public setting takes precedence over legacy apps.
export const deployment = { VESSEL_ORIGIN: 'https://Records.example:8443/', BLESS_ORIGIN: 'https://legacy.example' }

function route(app, path, contents) {
  const dir = join(app, 'app', path)
  mkdirSync(dir)
  writeFileSync(join(dir, path === 'profile' ? 'page.tsx' : 'route.ts'), contents)
}

export function addProfile(app, sdk) {
  route(app, 'profile', `
    "use client"
    import type { LoadContext, PageProps } from "${sdk}"
    export const cache = { seconds: 60 } as const
    export function load({ request, headers }: LoadContext) {
      if (!(request instanceof Request) || !['GET', 'HEAD'].includes(request.method)) throw Error('Expected a Web Request')
      if (request.method === 'HEAD') headers.set('X-Profile-Method', request.method)
      const visitor = request.headers.get('cookie') ?? request.headers.get('authorization') ?? 'guest'
      if (visitor !== 'guest') headers.set('CDN-Cache-Control', 'public')
      return {
        visitor, title: '<Field & Stone>', url: request.url, host: request.headers.get('host'),
        details: request.url.includes('view=full') ? 'Café '.repeat(25000) :
          request.url.includes('view=orders') ? Array.from({length:512}, (_, id) =>
            ({ id, visitor, title:'Limited edition record with illustrated sleeve' })) : '',
        mode: import.meta.env.MODE, dev: import.meta.env.DEV, prod: import.meta.env.PROD,
        proxy: ['x-forwarded-host', 'x-forwarded-proto', 'forwarded', 'x-real-ip'].some(k => request.headers.has(k))
      }
    }
    export default function Profile({ data }: PageProps<typeof load>) {
      return <h1>{data.title}</h1>
    }
  `)
}

export async function checkProfile(url) {
  async function read(visitor, credentials) {
    const response = await fetch(url + '/profile?view=sample', {
      headers: { ...credentials, 'x-forwarded-host': 'edge.example', 'x-forwarded-proto': 'http',
        forwarded: 'host=edge.example', 'x-real-ip': '192.0.2.1' }, signal: AbortSignal.timeout(8000)
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(response.headers.has('cdn-cache-control'), false)
    const html = await response.text()
    assert.ok(html.includes('&lt;Field &amp; Stone&gt;'))
    const state = html.match(/<script id="__bless" type="application\/json">([^<]*)<\/script>/)?.[1]
    assert.ok(state && !state.includes('&'))
    // Public cached loaders deliberately receive a headerless request. The URL
    // is canonical for both public and private requests.
    assert.deepEqual(JSON.parse(state).data, {
      visitor, title: '<Field & Stone>', url: 'https://records.example:8443/profile?view=sample', details: '',
      mode: 'production', dev: false, prod: true,
      host: credentials ? 'records.example:8443' : null, proxy: false
    })
  }
  await read('guest')
  await Promise.all([read('visitor=Ada', { cookie: 'visitor=Ada' }), read('Lin', { authorization: 'Lin' })])
  await read('guest')
}

export async function checkNavigations(url) {
  // Cross the short-burst threshold with cookies and bearer credentials on
  // one URL. Each row must belong to the client who requested it.
  await Promise.all(Array.from({ length: 48 }, async (_, i) => {
    const visitor = i % 2 ? 'visitor=' + i : 'Bearer visitor-' + i
    const credentials = i % 2 ? { cookie: visitor } : { authorization: visitor }
    const response = await fetch(url + '/profile?view=orders', {
      headers: { accept:'application/vnd.vessel+json', 'accept-encoding':'gzip', ...credentials },
      signal: AbortSignal.timeout(8000)
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('x-bless-cache'), 'bypass')
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(response.headers.has('cdn-cache-control'), false)
    assert.equal(response.headers.get('content-encoding'), 'gzip')
    const { data } = await response.json()
    assert.equal(data.visitor, visitor)
    assert.deepEqual(data.details, Array.from({ length: 512 }, (_, id) =>
      ({ id, visitor, title:'Limited edition record with illustrated sleeve' })))
  }))
  const path = '/profile?view=full'
  async function navigate(encoding, decision, credentials = {}) {
    const response = await fetch(url + path, {
      headers: { accept: 'application/vnd.vessel+json', 'accept-encoding': encoding, ...credentials },
      signal: AbortSignal.timeout(8000)
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('x-bless-cache'), decision)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(response.headers.has('cdn-cache-control'), false)
    assert.equal(response.headers.get('content-encoding'), encoding === 'gzip' ? 'gzip' : null)
    assert.match(response.headers.get('vary'), /Accept-Encoding/i)
    const { data } = await response.json()
    assert.equal(data.details, 'Café '.repeat(25000))
    assert.equal(data.url, 'https://records.example:8443' + path)
    assert.equal(data.visitor, credentials.cookie ?? credentials.authorization ?? 'guest')
    return data
  }
  const first = await navigate('gzip', 'miss')
  // Interleave public hits and large per-visitor responses on the same URL.
  // Each response must preserve its own identity and negotiated encoding.
  await Promise.all([
    ...Array.from({ length: 12 }, (_, i) => navigate('gzip', 'bypass', { cookie: 'visitor=' + i })),
    navigate('gzip', 'hit'),
    navigate('identity', 'bypass', { cookie: 'visitor=Ada' }),
    navigate('gzip', 'bypass', { authorization: 'Lin' }),
    navigate('gzip', 'bypass', { 'cache-control': 'no-cache' })
  ])
  const head = await fetch(url + path, {
    method: 'HEAD', headers: { 'accept-encoding': 'gzip' }, signal: AbortSignal.timeout(8000)
  })
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('x-bless-cache'), 'bypass')
  assert.equal(head.headers.get('x-profile-method'), 'HEAD')
  assert.equal(head.headers.get('content-encoding'), 'gzip')
  assert.ok(Number(head.headers.get('content-length')) > 0)
  assert.equal(await head.text(), '')
  for (const encoding of ['identity', 'gzip;q=0', 'gzip'])
    assert.deepEqual(await navigate(encoding, 'hit'), first)
  const html = await fetch(url + path)
  assert.equal(html.headers.get('x-bless-cache'), 'hit')
  assert.match(await html.text(), /<h1>&lt;Field &amp; Stone&gt;<\/h1>/)
  await navigate('gzip', 'hit')
  return path
}

// Check capabilities in the shipped executable, never the runner's own SQLite.
export function addDatabaseCheck(app) {
  route(app, 'capabilities', `
    import { DatabaseSync } from 'node:sqlite'
    export function GET() {
      const db = new DatabaseSync('capabilities.sqlite')
      try {
        return Response.json(db.prepare("SELECT sqlite_version() AS version, sqlite_compileoption_used('ENABLE_FTS5') AS fts, sqlite_compileoption_used('OMIT_LOAD_EXTENSION') AS omitted, (SELECT count(*) FROM pragma_module_list WHERE name = 'fts5') AS modules").get())
      } finally { db.close() }
    }
  `)
}

export async function checkDatabase(server, host) {
  const response = await server.get('/capabilities')
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.deepEqual(result, { version: host.sqlite, fts: 0, omitted: 1, modules: 0 })
  console.log('Verified SQLite ' + result.version + ' without FTS5 or extension loading on ' + host.target)
}
