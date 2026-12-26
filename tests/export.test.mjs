import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { exportSite } from '../packages/blessjs/src/export.mjs'
import { digest, root, text } from './support.mjs'

function site(t) {
  mkdirSync(join(root, '.work'), { recursive: true })
  const dir = mkdtempSync(join(root, '.work/export-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const put = (file, contents) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    writeFileSync(join(dir, file), contents)
  }
  put('tsconfig.json', text(join(root, 'tests/fixture/tsconfig.json')))
  put('app/page.tsx', 'export default () => <main>Home</main>')
  return { dir, put, dist: join(dir, 'dist') }
}

const snapshot = html => JSON.parse(html.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1])

test('static files share the server tree, data and assets but no private modules', async t => {
  const { dir, put, dist } = site(t)
  const old = process.env.VESSEL_ORIGIN
  process.env.VESSEL_ORIGIN = 'https://archive.example'
  t.after(() => { if (old === undefined) delete process.env.VESSEL_ORIGIN; else process.env.VESSEL_ORIGIN = old })
  put('vessel.config.json', JSON.stringify({
    trailingSlash: 'always', redirects: [{ source: '/previous', destination: '/' }]
  }))
  put('public/icon.svg', '<svg/>')
  // This case checks the hydration payload, including escaping and error metadata.
  put('app/layout.tsx', '"use client"; export default ({ children }: { children: React.ReactNode }) => <main>{children}</main>')
  put('app/page.tsx', `
    import type { PageProps } from 'blessjs'
    export const prerender = true
    export async function load() { return { title: 'Archive', unsafe: '</script><script>escape</script>' } }
    export default function Home({data}: PageProps<typeof load>) { return <h1>{data.title}</h1> }
  `)
  put('lib/paths.server.ts', `
    const draft = 'hidden-entry-test'
    export const slugs = [draft, 'café au lait', 'two'].filter(value => value !== draft)
  `)
  put('app/posts/[slug]/page.tsx', `
    import type { LoadContext, PageProps } from 'blessjs'
    import { slugs } from '../../../lib/paths.server'
    import './post.css'
    const tags = ['archive']
    export async function generateStaticParams() { return slugs.map(slug => ({ slug })) }
    export function load({params, request}: LoadContext<'slug'>) {
      return { slug: params.slug, url: request.url, tags }
    }
    export default function Post({data}: PageProps<typeof load>) {
      data.tags.push('rendered')
      return <h1>{data.slug}</h1>
    }
  `)
  put('app/posts/[slug]/post.css', 'h1 { font-weight: 500 }')
  put('app/docs/[lang]/[...parts]/page.tsx', `
    import type { LoadContext, PageProps } from 'blessjs'
    export const generateStaticParams = () => [{lang: 'en', parts: ['one', 'two']}]
    export function load({params}: LoadContext<'lang','parts'>) { return params }
    export default function Docs({data}: PageProps<typeof load>) { return <h1>{data.parts.join('/')}</h1> }
  `)
  for (const file of ['404', 'error']) put('app/' + file + '.tsx', `
    import type { ErrorPageProps } from 'blessjs'
    export default ({ data }: ErrorPageProps) => <p>{data.status}</p>
  `)
  put('app/rss.xml/route.ts', `
    export const prerender = true
    export function GET(request: Request) {
      return new Response('<feed>' + request.url + '</feed>', { headers: { 'Content-Type': 'application/rss+xml' } })
    }
  `)
  const { manifest, pages, endpoints, warnings } = await exportSite(dir)
  assert.equal(pages, 6)
  assert.equal(endpoints, 1)
  assert.match(warnings.join(' '), /redirects/)
  assert.match(warnings.join(' '), /trailingSlash/)
  const home = text(join(dist, 'index.html'))
  assert.match(home, /<main><h1>Archive<\/h1><\/main>/)
  assert.ok(!home.includes('</script><script>escape'))
  assert.equal(snapshot(home).data.unsafe, '</script><script>escape</script>')
  assert.equal(snapshot(home).static, true)
  assert.equal(snapshot(home).errorRoute.pattern, '/_bless/error')
  const post = text(join(dist, 'posts/café au lait/index.html'))
  assert.match(post, /<h1>café au lait<\/h1>/)
  assert.deepEqual(snapshot(post).data, {
    slug: 'café au lait', url: 'https://archive.example/posts/caf%C3%A9%20au%20lait/', tags: ['archive']
  })
  assert.deepEqual(snapshot(text(join(dist, 'posts/two/index.html'))).data.tags, ['archive'])
  assert.equal(snapshot(text(join(dist, '500.html'))).errorRoute, undefined)
  assert.ok(post.includes(snapshot(post).route.css[0]))
  assert.deepEqual(snapshot(text(join(dist, 'docs/en/one/two/index.html'))).data, {lang:'en', parts:['one','two']})
  for (const status of [404, 500]) assert.ok(text(join(dist, status + '.html')).includes(`<main><p>${status}</p></main>`))
  assert.equal(text(join(dist, 'rss.xml')), '<feed>https://archive.example/rss.xml</feed>')
  assert.equal(text(join(dist, 'icon.svg')), '<svg/>')
  for (const asset of manifest.assets) {
    assert.equal(digest(join(dist, asset.path)), digest(join(dir, '.bless/build', asset.file)))
    assert.doesNotMatch(text(join(dist, asset.path)), /hidden-entry-test|generateStaticParams/)
  }
  assert.ok(!existsSync(join(dist, 'server')))
  assert.ok(!existsSync(join(dist, 'manifest.json')))
})

test('pure data renders export the visible markup without a snapshot or script assets', async t => {
  const { dir, put, dist } = site(t)
  put('app/page.tsx', `
    export const prerender = true
    export function load() { return { name:'Record <3', unused:'omitted-data' } }
    export default ({data}: {data: ReturnType<typeof load>}) => <h1>{data.name}</h1>`)
  const {manifest} = await exportSite(dir)
  const html = text(join(dist, 'index.html'))
  assert.match(html, /<h1>Record &lt;3<\/h1>/)
  assert.doesNotMatch(html, /omitted-data|<script|modulepreload/)
  assert.equal(manifest.boot, null)
  assert.equal(manifest.index, null)
  assert(!manifest.assets.some(a=>a.path.endsWith('.js')))
})

test('runtime-only loaders and unsafe responses fail before replacing the previous export', async t => {
  const { dir, put, dist } = site(t)
  await exportSite(dir)
  const previous = digest(join(dist, 'index.html'))
  const manifest = digest(join(dir, '.bless/build/manifest.json'))
  const reject = async expected => {
    await assert.rejects(exportSite(dir), expected)
    assert.equal(digest(join(dist, 'index.html')), previous)
    assert.equal(digest(join(dir, '.bless/build/manifest.json')), manifest)
    assert.deepEqual(readdirSync(join(dir, '.bless')).sort(), ['build', 'static-files.json'])
  }
  const page = code => put('app/page.tsx', code + '\nexport default () => <p>Changed</p>')
  page('export function load() { throw Error("must not run") }')
  await reject(/server loader.*prerender/)
  page('export const prerender = true; export function load({headers}:{headers:Headers}) { headers.set("Set-Cookie","secret"); return null }')
  await reject(/response header set-cookie/)
  page('export const prerender = true; export const load = () => new Date()')
  await reject(/JSON data only/)
  page('export const prerender = true; export function load() { throw new Response(null, {status: 404}) }')
  await reject(/app\/page.tsx threw an HTTP 404/)
  page('')
  const api = code => put('app/api/route.ts', 'export const prerender = true; ' + code)
  api('export const GET = () => Response.json({}); export const POST = GET')
  await reject(/API handler.*GET/)
  api('export const GET = () => Response.redirect("https://archive.example")')
  await reject(/status 200/)
  api('export const GET = () => new Response("private", {headers: {"Cache-Control":"private"}})')
  await reject(/response header cache-control/)
})

test('static export defaults to serial paths and only overlaps the requested number', async t => {
  const { dir, put, dist } = site(t)
  for (const concurrency of [0, 1.5, 17, -1, '', '2e0', 'auto'])
    await assert.rejects(exportSite(dir, { concurrency }), /whole number from 1 to 16/)
  assert.equal(existsSync(dist), false)
  put('app/books/[id]/page.tsx', `
    import type { LoadContext, PageProps } from 'blessjs'
    let active = 0, peak = 0
    export const generateStaticParams = () => Array.from({length: 8}, (_, id) => ({id: String(id)}))
    export async function load({params}: LoadContext<'id'>) {
      peak = Math.max(++active, peak)
      await new Promise<void>(resolve => setImmediate(resolve))
      active--
      return { id: params.id, peak }
    }
    export default function Book({data}: PageProps<typeof load>) { return <p data-peak={data.peak}>{data.id}</p> }
  `)
  for (const concurrency of [undefined, '3', 16]) {
    const result = await exportSite(dir, { concurrency })
    assert.equal(result.pages, 9)
    for (let id = 0; id < 8; id++) {
      const html = text(join(dist, 'books/' + id + '/index.html'))
      const peak = Math.min(8, Number(concurrency ?? 1))
      assert.ok(html.includes(`<p data-peak="${peak}">${id}</p>`))
      assert.doesNotMatch(html, /<script/)
    }
  }
})

test('failed concurrent exports drain in-flight work and retain the previous build and site', async t => {
  const { dir, put, dist } = site(t)
  const marker = join(dir, 'finished.txt')
  await exportSite(dir)
  const files = [join(dist, 'index.html'), join(dir, '.bless/build/manifest.json'), join(dir, '.bless/static-files.json')]
  const before = files.map(digest)
  put('app/books/[id]/page.tsx', `
    import {appendFileSync} from 'node:fs'
    import type {LoadContext} from 'blessjs'
    export const generateStaticParams = () => ['failed', 'started', 'queued'].map(id => ({ id }))
    export async function load({params}: LoadContext<'id'>) {
      if (params.id === 'failed') throw Error('unavailable')
      await new Promise<void>(resolve => setImmediate(resolve))
      appendFileSync(${JSON.stringify(marker)}, params.id)
      return params
    }
    export default () => <p>Book</p>
  `)
  await assert.rejects(exportSite(dir, { concurrency: 2 }), /unavailable/)
  assert.equal(text(marker), 'started')
  assert.deepEqual(files.map(digest), before)
  assert.ok(!readdirSync(join(dir, '.bless')).some(name => name.startsWith('export-')))
  assert.ok(!existsSync(join(dist, 'books')))
})

test('route parameters cannot change shape, repeat paths, or shadow assets and literal routes', async t => {
  const { dir, put, dist } = site(t)
  put('public/posts/poster.svg', '<svg/>')
  put('app/posts/new/page.tsx', 'export default () => <h1>New</h1>')
  const generate = async (records, expected) => {
    put('app/posts/[...slug]/page.tsx', `
      export const generateStaticParams = () => ${JSON.stringify(records)}
      export default () => <h1>Post</h1>
    `)
    await assert.rejects(exportSite(dir, { concurrency: 2 }), expected)
    assert.ok(!existsSync(dist))
  }
  await generate([{ slug: ['..', 'escape'] }], /safe, non-empty/)
  await generate([{ slug: 'one/two' }], /string array/)
  await generate([{ slug: ['one'] }, { slug: ['one'] }], /Duplicate/)
  await generate([{ slug: ['new'] }], /shadowed/)
  await generate([{ slug: ['poster.svg'] }], /shadowed/)
})

test('re-export removes stale files and retains unrelated files, edits and links', async t => {
  const { dir, put, dist } = site(t)
  put('public/old.txt', 'old')
  await exportSite(dir)
  rmSync(join(dir, 'public/old.txt'))
  await exportSite(dir)
  assert.ok(!existsSync(join(dist, 'old.txt')))
  put('dist/standalone', 'user binary')
  await assert.rejects(exportSite(dir), /dist\/standalone/)
  assert.equal(text(join(dist, 'standalone')), 'user binary')
  rmSync(join(dist, 'standalone'))
  put('dist/index.html', 'user edit')
  await assert.rejects(exportSite(dir), /dist\/index.html/)
  assert.equal(text(join(dist, 'index.html')), 'user edit')
  rmSync(join(dist, 'index.html'))
  symlinkSync('../tsconfig.json', join(dist, 'index.html'))
  await assert.rejects(exportSite(dir), /link.*dist\/index.html/)
  assert.equal(text(join(dist, 'index.html')), text(join(dir, 'tsconfig.json')))
  put('dist/index.md', 'post-build output')
  const config = text(join(dir, 'tsconfig.json'))
  await exportSite(dir, { force: true })
  assert.match(text(join(dist, 'index.html')), /<!doctype html>/)
  assert.ok(!existsSync(join(dist, 'index.md')))
  assert.equal(text(join(dir, 'tsconfig.json')), config)
})
