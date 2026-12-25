// Only the disposable npm smoke app contains these routes. Exercise each
// production transport with the same traffic and the same loader policy.
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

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
      const visitor = request.headers.get('cookie') ?? request.headers.get('authorization') ?? 'guest'
      if (visitor !== 'guest') headers.set('CDN-Cache-Control', 'public')
      return { visitor, title: '<Field & Stone>', proxy: request.headers.get('x-forwarded-host') }
    }
    export default function Profile({ data }: PageProps<typeof load>) {
      return <h1>{data.title}</h1>
    }
  `)
}

export async function checkProfile(url) {
  async function read(visitor, credentials) {
    const response = await fetch(url + '/profile', {
      headers: { ...credentials, 'x-forwarded-host': 'edge.example' }, signal: AbortSignal.timeout(8000)
    })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'private, no-store')
    assert.equal(response.headers.has('cdn-cache-control'), false)
    const html = await response.text()
    assert.ok(html.includes('&lt;Field &amp; Stone&gt;'))
    const state = html.match(/<script id="__bless" type="application\/json">([^<]*)<\/script>/)?.[1]
    assert.ok(state && !state.includes('&'))
    assert.deepEqual(JSON.parse(state).data, { visitor, title: '<Field & Stone>', proxy: null })
  }
  await read('guest')
  await Promise.all([read('visitor=Ada', { cookie: 'visitor=Ada' }), read('Lin', { authorization: 'Lin' })])
  await read('guest')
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
