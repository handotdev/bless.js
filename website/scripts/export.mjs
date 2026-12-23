// After npm run build, run node scripts/export.mjs. No live app server is shipped.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const build = join(root, '.bless/build')
const dist = join(root, 'dist')
const manifest = JSON.parse(readFileSync(join(build, 'manifest.json'), 'utf8'))
const pages = new Map([['/', 'home'], ['/docs', 'docs'], ['/example', 'example']])
const navigation = 'application/vnd.bless+json'
const starter = '/create-bless-0.1.0-alpha.1.tgz'
// The local alpha has different bytes under the same filename. Pin the public artifact.
const release = '3646fb12f0ebdce64d1e11c258667b82607bbbd5'
const config = {
  redirects: [{
    source: starter, permanent: false,
    destination: `https://raw.githubusercontent.com/handotdev/bless.js/${release}/artifacts${starter}`
  }],
  headers: [...pages.keys()].map(source => ({
    source, headers: [{ key: 'Vary', value: 'Accept' }, { key: 'Cache-Control', value: 'no-store' }]
  })),
  rewrites: [...pages].flatMap(([source, name]) => [
    {
      source, destination: `/_pages/${name}.json`,
      has: [{ type: 'header', key: 'accept', value: 'application/vnd\\.bless\\+json' }]
    },
    { source, destination: `/_pages/${name}.html` }
  ])
}

async function prerender(origin, output) {
  const read = async (path, accept, type) => {
    const response = await fetch(origin + path, {
      headers: { Accept: accept }, redirect: 'error', signal: AbortSignal.timeout(12000)
    })
    assert.equal(response.status, 200, path)
    assert.equal(response.headers.get('x-bless-engine'), 'blood')
    assert.equal(response.headers.get('content-type')?.split(';')[0], type)
    assert(!response.headers.has('set-cookie'), 'Cannot export session-specific pages')
    return response.text()
  }
  mkdirSync(join(output, '_pages'))
  for (const [source, name] of pages) {
    const html = await read(source, 'text/html', 'text/html')
    const json = await read(source, navigation, 'application/json')
    const state = html.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)
    assert(state && html.includes(`src="${manifest.boot}"`), 'Missing hydration entry')
    const snapshot = JSON.parse(json)
    assert.deepEqual(JSON.parse(state[1]), snapshot, 'Loader data differs between HTML and navigation')
    assert.equal(snapshot.build, manifest.id, 'Stale server. Rebuild and restart before exporting.')
    assert.equal(snapshot.index, manifest.index)
    assert.deepEqual(snapshot.route, manifest.routes.find(r => r.pattern === source).browser)
    writeFileSync(join(output, '_pages', name + '.html'), html)
    writeFileSync(join(output, '_pages', name + '.json'), json)
  }
}

async function withServer(output) {
  const server = spawn(process.execPath, [
    'node_modules/blessjs/bin/bless.mjs', 'start', '--engine', 'blood', '--host', '127.0.0.1', '--port', '0'
  ], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] })
  const closed = once(server, 'close')
  const timeout = setTimeout(() => server.kill('SIGTERM'), 30000)
  try {
    for await (const line of createInterface({ input: server.stdout })) {
      const origin = line.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0]
      if (origin) return await prerender(origin, output)
    }
    throw new Error('The local Blood server did not start.')
  } finally {
    clearTimeout(timeout)
    server.kill('SIGTERM')
    await closed
  }
}

assert.equal(manifest.dev, false)
assert.deepEqual(manifest.routes.map(r => r.pattern).sort(), [...pages.keys()])
assert(manifest.routes.every(r => r.kind === 'page'))
const stage = mkdtempSync(join(root, '.bless/export-'))
try {
  await withServer(stage)
  // Copy the browser allowlist only. Never copy the private build tree or unlisted files.
  for (const { path, kind, file, bytes } of manifest.assets) {
    if (path === starter) continue
    assert(!path.split('/').some(segment => segment.startsWith('.')))
    if (kind === 'asset') {
      assert.match(path, /^\/_bless\/[\w.-]+\.(?:js|css|json)$/)
      assert.equal(file, 'client/' + path.slice('/_bless/'.length))
    } else {
      assert.equal(kind, 'public')
      assert.match(path, /^\/(?:angel\.webp|star\.svg|benchmarks\.json|record-picker\.zip|sleeves\/[\w-]+\.svg|type\/[\w-]+\.(?:txt|woff2))$/)
      assert.equal(file, 'public' + path)
    }
    const input = join(build, file)
    const info = lstatSync(input)
    assert(info.isFile() && info.size === bytes, 'Invalid asset ' + path)
    const target = join(stage, path)
    mkdirSync(dirname(target), { recursive: true })
    copyFileSync(input, target)
  }
  writeFileSync(join(stage, 'vercel.json'), JSON.stringify(config, null, 2) + '\n')
  if (existsSync(dist)) {
    assert(!lstatSync(dist).isSymbolicLink() && existsSync(join(dist, '_pages/home.html')), 'Unexpected dist directory')
    const old = stage + '-previous'
    renameSync(dist, old)
    try { renameSync(stage, dist) } catch (error) { renameSync(old, dist); throw error }
    rmSync(old, { recursive: true, force: true })
  } else renameSync(stage, dist)
  console.log(`Exported Bless ${manifest.id} to dist/ · 3 HTML routes, 3 matching data snapshots · Blood stopped`)
} finally {
  rmSync(stage, { recursive: true, force: true })
}
