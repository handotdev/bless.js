// Run with node tests/routing-server.mjs. One fixture covers both HTTP adapters.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { get } from 'node:http'
import { dirname, join } from 'node:path'
import { build, cli, eventually, root, serve, text } from './support.mjs'

mkdirSync(join(root, '.work'), { recursive: true })
const dir = mkdtempSync(join(root, '.work/routing-server-'))
function put(file, source) {
  mkdirSync(dirname(join(dir, file)), { recursive: true })
  writeFileSync(join(dir, file), source)
}
const statusPage = label => `
  import type { ErrorPageProps } from 'blessjs'
  export default function Status({data}: ErrorPageProps) {
    return <h1>{'${label} ' + data.status}</h1>
  }
`
const config = JSON.stringify({
  trailingSlash: 'always',
  redirects: [
    ...Array.from({ length: 24 }, (_, i) => ({ source: '/archive/' + i + '/:id', destination: '/docs/:id' })),
    { source: '/old/[...parts]', destination: '/docs/[...parts]/?from=old#intro', permanent: true },
    { source: '/logo.txt', destination: '/docs/new/' }
  ]
})
function fixture() {
  put('tsconfig.json', text(join(root, 'tests/fixture/tsconfig.json')))
  put('app/layout.tsx', 'export default ({children}: {children: React.ReactNode}) => <main>{children}</main>')
  put('app/404.tsx', statusPage('Missing'))
  put('app/error.tsx', statusPage('Failure'))
  put('app/docs/new/page.tsx', 'export default () => <h1>Literal</h1>')
  put('app/docs/[id]/page.tsx', 'export default () => <h1>Single</h1>')
  put('app/[a]/[b]/[c]/route.ts', 'export function GET() { return new Response("other API") }')
  put('app/docs/[...parts]/page.tsx', `
    import type { LoadContext, PageProps } from 'blessjs'
    export function load({params}: LoadContext<never, 'parts'>) {
      if (params.parts[0] === 'gone') throw new Response('private body', { status: 404 })
      if (params.parts[0] === 'broken') throw Error('private message')
      return params.parts
    }
    export default function Docs({data}: PageProps<typeof load>) { return <h1>{data.join(' / ')}</h1> }
  `)
  put('public/logo.txt', 'original logo')
  put('vessel.config.json', config)
}

const navigation = { headers: { Accept: 'application/vnd.bless+json' } }
async function check(engine, mode) {
  if (mode === 'dev') {
    rmSync(join(dir, 'app/404.tsx'))
    rmSync(join(dir, 'vessel.config.json'))
  }
  const server = await serve(dir, { engine, mode })
  async function read(path, status, init) {
    const response = await server.get(path, { redirect: 'manual', ...init })
    const body = await response.text()
    assert.equal(response.status, status, engine + ' ' + mode + ' ' + path)
    assert.equal(response.headers.get('x-bless-engine'), engine)
    assert.doesNotMatch(body, /private body|private message|file:\/\/|at (?:load|render)\b/)
    return body
  }
  async function redirect(path, status, destination) {
    const response = await server.get(path, { redirect: 'manual' })
    await response.text()
    assert.equal(response.status, status, path)
    assert.equal(response.headers.get('location'), destination)
    return true
  }
  try {
    if (mode === 'dev') {
      assert.doesNotMatch(await read('/missing/', 404), /Missing 404/)
      put('app/404.tsx', statusPage('Missing'))
      await eventually(async () => (await read('/missing/', 404)).includes('Missing 404'))
      assert.equal(await read('/logo.txt', 200), 'original logo')
      put('vessel.config.json', config)
      await eventually(() => redirect('/logo.txt', 307, '/docs/new/'))
    }
    assert.match(await read('/docs/new/', 200), /<h1>Literal<\/h1>/)
    const head = await server.get('/docs/new/', { method: 'HEAD' })
    assert.equal(head.status, 200)
    assert.equal(await head.text(), '')
    assert.match(head.headers.get('server-timing'), /routing;dur=.*modules;dur=.*render;dur=.*handler;dur=/)
    assert.equal(head.headers.get('x-bless-cache'), 'none')
    // A page without a loader must still reject a host that is not a valid URL.
    const status = await new Promise((resolve, reject) => {
      get(server.url + '/docs/new/', { headers: { host: '999.999.999.999' } }, response => {
        response.resume()
        response.once('end', () => resolve(response.statusCode))
      }).once('error', reject)
    })
    assert.equal(status, 400)
    assert.match(await read('/docs/one/', 200), /<h1>Single<\/h1>/)
    assert.equal(await read('/other/one/two/', 200), 'other API')
    const path = '/docs/caf%C3%A9/%252F/'
    assert.match(await read(path, 200), /<h1>café \/ %2F<\/h1>/)
    assert.deepEqual(JSON.parse(await read(path, 200, navigation)).data, ['café', '%2F'])
    for (const [url, status] of [['/',404], ['/docs/',404], ['/docs/gone/now/',404], ['/docs/broken/now/',500]]) {
      const heading = status === 404 ? 'Missing 404' : 'Failure 500'
      assert.ok((await read(url, status)).includes('<main><h1>' + heading + '</h1></main>'), url)
      const snapshot = JSON.parse(await read(url, status, navigation))
      assert.equal(snapshot.data.status, status)
      assert.ok(snapshot.route.modules.length)
    }
    assert.equal(await read('/missing/', 404, { method: 'HEAD' }), '')
    await redirect('/logo.txt', 307, '/docs/new/')
    await redirect('/docs/new?q=1', 308, '/docs/new/?q=1')
    const source = '/old/a/b?q=one+two&q=3'
    const destination = '/docs/a/b/?from=old&q=one+two&q=3#intro'
    await redirect(source, 308, destination)
    assert.deepEqual(JSON.parse(await read(source, 200, navigation)), { redirect: destination })
    if (mode === 'dev') {
      put('vessel.config.json', JSON.stringify({ trailingSlash: 'never' }))
      await eventually(() => redirect('/docs/new/?q=2', 308, '/docs/new?q=2'))
      assert.equal(await read('/logo.txt', 200), 'original logo')
    }
    console.log('Verified server routing for ' + engine + ' ' + mode)
  } finally { await server.stop() }
}

try {
  fixture()
  build(dir)
  const engines = ['node']
  if (existsSync(join(dirname(cli), 'bless-' + process.platform + '-' + process.arch))) engines.push('blood')
  for (const engine of engines) {
    await check(engine, 'start')
    await check(engine, 'dev')
  }
} finally { rmSync(dir, { recursive: true, force: true }) }
