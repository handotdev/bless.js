// Serve two separately compiled releases at one origin. Keep immutable
// assets from both builds available, as a deployment with a CDN would.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, request } from 'node:http'
import { basename, dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { testBrowser } from './release-browser.mjs'
import { build, eventually, json, root, serve, watchErrors } from './support.mjs'
import { testSDK } from './test-sdk.mjs'

// Pass --from <published tarball> for an actual SDK upgrade. The local
// website lock pins both the allowed version and the package integrity.
const [flag, archive] = process.argv.slice(2)
assert.ok(process.argv.length === 2 || (process.argv.length === 4 && flag === '--from' && archive), 'Use node tests/rollout.mjs [--from file.tgz]')
function published() {
  const {version,integrity} = json(join(root,'examples/docs/package-lock.json')).packages['node_modules/vessel-react']
  const {runtimes} = json(join(root,'.work/npm-release/manifest.json'))
  console.log('Starting the rollout from the locked website package',version)
  return {sdkDir:dirname(archive),manifest:{version,runtimes,framework:{filename:basename(archive),integrity}}}
}

const home = mkdtempSync(join(root, '.work/rollout-'))
const assets = new Map()
function release(version) {
  const dir = join(home, version)
  const app = join(dir, 'app')
  mkdirSync(app, { recursive:true })
  mkdirSync(join(dir,'public'))
  writeFileSync(join(dir,'public/preview.mp4'),version.repeat(8192))
  const bin = testSDK(dir, version === 'A' && archive ? published() : undefined)
  copyFileSync(join(root, 'tests/fixture/tsconfig.json'), join(dir, 'tsconfig.json'))
  writeFileSync(join(app, 'store.server.ts'), `
    import { DatabaseSync } from 'node:sqlite'
    import { setTimeout as wait } from 'node:timers/promises'
    import { onShutdown } from 'vessel-react/server'
    const db = new DatabaseSync(process.env.TEST_DATABASE!)
    onShutdown(() => { db.close(); console.log('Closed store ${version}') })
    function account(request: Request) {
      const session = request.headers.get('cookie')
      if (session === 'session=first') return 1
      if (session === 'session=second') return 2
      throw new Response(null, {status:401})
    }
    export function read(request: Request) {
      return db.prepare('SELECT revision FROM records WHERE id=?').get(account(request)) as {revision:number}
    }
    export async function save(request: Request, revision: string) {
      const id = account(request)
      if (id === 2) {
        console.log('Write in flight')
        await wait(350, undefined, {signal:request.signal})
      }
      return db.prepare('UPDATE records SET revision=revision+1 WHERE id=? AND revision=?')
        .run(id, revision).changes
    }
  `)
  writeFileSync(join(app, 'page.tsx'), `
    import { Link, useHydrated, type ActionContext, type PageProps, type LoadContext } from 'vessel-react'
    import { read, save } from './store.server'
    export function load({ request }: LoadContext) { return read(request) }
    export async function action({ request, formData }: ActionContext) {
      if (!await save(request, String(formData.get('revision')))) return { error: 'Already updated' }
    }
    export default function Editor({ data, actionData }: PageProps<typeof load, typeof action>) {
      const ready = useHydrated()
      return <main>
        <h1>Editor ${version}</h1><output>{data.revision}</output>
        <form method="post">
          <input type="hidden" name="revision" value={data.revision} />
          <button disabled={!ready}>Save</button>
        </form>
        {actionData && <p role="alert">{actionData.error}</p>}
        <Link href="/?review=1">Review</Link>
      </main>
    }
  `)
  if (version === 'B') {
    // A new page changes the shared module graph across releases.
    mkdirSync(join(app, 'help'))
    writeFileSync(join(app, 'help/page.tsx'), `
      import { useHydrated } from 'vessel-react'
      export default function Page() { return <button disabled={!useHydrated()}>Help</button> }
    `)
  }
  mkdirSync(join(app,'guide/[id]'), {recursive:true})
  writeFileSync(join(app,'guide/[id]/page.tsx'), `
    import { Link, useHydrated, type LoadContext, type PageProps } from 'vessel-react'
    export const prerender = ${version === 'B'}
    export const generateStaticParams = () => [{id:'one'},{id:'two'}]
    export function load({params}: LoadContext<'id'>) {
      return {title:'Guide ${version} ' + process.env.GUIDE_SOURCE + ' ' + params.id,
        next:'/guide/' + (params.id === 'one' ? 'two' : 'one')}
    }
    export default function Guide({data}:PageProps<typeof load>) {
      return <main><h1>{data.title}</h1>{useHydrated() && <Link href={data.next}>Next guide</Link>}</main>
    }
  `)
  build(dir, {...process.env, GUIDE_SOURCE:'built'}, bin)
  const out = join(dir, '.vessel/build')
  const manifest = json(join(out, 'manifest.json'))
  for (const asset of manifest.assets) {
    if (asset.kind !== 'asset') continue
    const bytes = readFileSync(join(out, asset.file))
    if (assets.has(asset.path)) assert.deepEqual(bytes, assets.get(asset.path).bytes)
    assets.set(asset.path, { type:asset.type, bytes })
  }
  return {dir, bin, id:manifest.id}
}

async function check(browser, engine, releases) {
  let upstream, posts = 0
  const builds = []
  const visits = []
  const proxy = createServer((req, res) => {
    const asset = assets.get(req.url)
    if (asset) return res.writeHead(200, {'Content-Type':asset.type}).end(asset.bytes)
    if (req.method === 'POST') posts++
    const guide = req.url.startsWith('/guide/')
    if (req.headers['x-vessel-build'] && !guide) {
      builds.push(req.headers['x-vessel-build'])
      // An older server returns its own snapshot even to a newer tab.
      // Simulate that response on the navigation after rollback.
      if (req.url === '/?review=1') {
        delete req.headers['x-vessel-build']
        delete req.headers['sec-fetch-dest']
      }
    }
    const call = request(upstream.url, {method:req.method, path:req.url, headers:req.headers}, response => {
      if (guide) {
        const type = response.headers['content-type']?.split(';')[0]
        visits.push([type, req.headers['x-vessel-build'] ?? null,
          response.headers['x-bless-cache'] === 'prerender', response.statusCode])
      }
      res.writeHead(response.statusCode, response.headers)
      response.pipe(res)
    })
    call.on('error', error => res.destroy(error))
    req.pipe(call)
  })
  const file = join(home, engine + '.sqlite')
  const db = new DatabaseSync(file)
  db.exec('CREATE TABLE records(id INTEGER PRIMARY KEY, revision INTEGER); INSERT INTO records VALUES(1,0),(2,7)')
  const servers = []
  const context = await browser.newContext()
  const anonymous = await browser.newContext()
  try {
    proxy.listen(0, '127.0.0.1')
    await once(proxy, 'listening')
    const url = 'http://127.0.0.1:' + proxy.address().port
    const env = { ...process.env, VESSEL_ORIGIN:url, VESSEL_ACCESS_LOG:'json', TEST_DATABASE:file, GUIDE_SOURCE:'live' }
    const start = async version => {
      const {dir, bin} = releases[version]
      const server = await serve(dir, {engine, bin, env})
      servers.push(server)
      return server
    }
    const post = (session, revision, headers) => fetch(url, {
      method:'POST', redirect:'manual', body:new URLSearchParams({revision}),
      headers:{origin:url, ...(session && {cookie:'session=' + session}), ...headers}
    })
    const original = await start('A')
    upstream = original
    // A media player can outlive the release it started on. A byte offset
    // alone cannot identify a file, even if both versions have the same size.
    async function media(version,previous) {
      const read = tag => fetch(url+'/preview.mp4',{headers:{range:'bytes=1024-2047',...(tag && {'if-range':tag})}})
      if (previous) {
        const stale = await read(previous)
        assert.equal(stale.status,200)
        assert.equal(stale.headers.get('content-range'),null)
        assert.equal(await stale.text(),version.repeat(8192))
      }
      if (archive && version==='A') return
      const piece = await read()
      assert.equal(piece.status,206)
      assert.equal(piece.headers.get('content-range'),'bytes 1024-2047/8192')
      assert.equal(await piece.text(),version.repeat(1024))
      const tag = piece.headers.get('etag')
      assert.match(tag,/^"[A-Za-z0-9_-]+"$/)
      assert.notEqual(tag,previous)
      return tag
    }
    const mediaA = await media('A')
    assert.equal((await post('', '0')).status, 401)
    // Keep an anonymous tab on the live page while the next build starts
    // serving its snapshots. This tab must not share the editor's cookie.
    const guide = await anonymous.newPage()
    guide.setDefaultTimeout(8000)
    const guideErrors = watchErrors(guide)
    async function readGuide(name) {
      if (!visits.length) await guide.goto(url+'/guide/one')
      else await guide.getByRole('link',{name:'Next guide'}).click()
      await guide.getByRole('heading',{name:'Guide '+name}).waitFor()
      await guide.getByRole('link',{name:'Next guide'}).waitFor()
      assert.deepEqual(guideErrors,[])
    }
    await readGuide('A live one')
    await context.addCookies([{ name:'session', value:'first', url, httpOnly:true }])
    const page = await context.newPage()
    const documents = []
    page.on('request', req => { if (req.isNavigationRequest()) documents.push(req.method()) })
    const errors = watchErrors(page)
    page.setDefaultTimeout(8000)
    async function ready(version, revision) {
      await page.getByRole('heading', {name:'Editor ' + version}).waitFor()
      await page.locator('button:enabled').waitFor()
      assert.equal(await page.locator('output').textContent(), revision)
      assert.deepEqual(errors, [])
    }
    await page.goto(url)
    await ready('A', '0')
    const next = await start('B')
    upstream = next
    const mediaB = await media('B',mediaA)
    await original.stop()
    assert.match(original.logs(), /Closed store A/)
    await readGuide('B built two')
    await readGuide('B built one')
    await page.getByRole('button', {name:'Save'}).click()
    await ready('B', '1')
    assert.equal(posts, 2)
    assert.deepEqual(documents,['GET','GET'])
    // Old tabs without a build ID must also leave the previous React graph.
    const legacy = {accept:'application/vnd.vessel+json','sec-fetch-dest':'empty'}
    const refresh = await fetch(url, {headers:{...legacy,cookie:'session=first'}})
    assert.deepEqual(await refresh.json(), {reload:true})
    assert.match(refresh.headers.get('cache-control'),/no-store/)
    const retry = await post('first', '0', legacy)
    assert.equal(retry.status, 422)
    assert.equal((await retry.json()).error.detail,'Already updated')
    const other = await fetch(url, {headers:{cookie:'session=second',accept:'application/vnd.vessel+json'}})
    assert.match(other.headers.get('cache-control'), /private, no-store/)
    assert.deepEqual((await other.json()).data, {revision:7})
    const rollback = await start('A')
    const saving = post('second', '7')
    await eventually(() => next.logs().includes('Write in flight'))
    upstream = rollback
    const [saved] = await Promise.all([saving, next.stop()])
    await media('A',mediaB)
    assert.equal(saved.status, 303)
    assert.match(next.logs(), /Closed store B/)
    assert.doesNotMatch(next.logs(), /session=first|session=second|shutdown callback failed/i)
    await page.getByRole('link', {name:'Review'}).click()
    await ready('A', '1')
    assert.equal(new URL(page.url()).search, '?review=1')
    assert.deepEqual(builds,[releases.A.id,releases.B.id])
    assert.deepEqual(documents,['GET','GET','GET'])
    assert.equal(posts, 4)
    assert.deepEqual(db.prepare('SELECT revision FROM records ORDER BY id').all().map(r => r.revision), [1,8])
    await readGuide('A live two')
    assert.deepEqual(visits, [
      ['text/html', null, false, 200],
      ['application/json', releases.A.id, false, 200], ['text/html', null, true, 200],
      ['application/json', releases.B.id, true, 200],
      ['application/json', releases.B.id, false, 200], ['text/html', null, false, 200]
    ])
    console.log(engine,'verified two document reloads across versions and a snapshot navigation within one build')
    console.log(engine, 'verified upgrade and rollback, one write from an old tab, stale retry, isolation, in-flight save and cleanup')
  } finally {
    await Promise.all([context.close(),anonymous.close()])
    await Promise.all(servers.map(server => server.stop()))
    proxy.closeAllConnections()
    await proxy[Symbol.asyncDispose]()
    db.close()
  }
}

let browser
try {
  const releases = {A:release('A'), B:release('B')}
  browser = await testBrowser()
  for (const engine of ['blood','node']) await check(browser, engine, releases)
} finally {
  await browser?.close()
  rmSync(home, {recursive:true, force:true})
}
