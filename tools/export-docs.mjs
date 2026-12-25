// Build the docs with the workspace compiler and stage a separate public directory.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chapters, siteOrigin } from '../examples/docs/lib/contents.ts'

const docs = fileURLToPath(new URL('../examples/docs', import.meta.url))
const build = join(docs, '.bless/build')
const dist = join(docs, 'dist')
const pages = ['/', '/example', '/listen']
const guides = chapters.map(chapter => chapter.path)
const publicPaths = [...pages, ...guides]
const navigation = 'application/vnd.bless+json'

// These snapshots stay out of the client route index and guide search.
// Publish individual files only. The working studies also contain private logs.
export const reportFiles = [
  'report.css', 'report.js', 'field.js', 'archive.css', 'comparison.css', 'runtime.css',
  'index.html', 'launch.html', 'history.html', 'shop.html',
  'frameworks.html', 'drivers.html', 'runtime.html', 'engines.html',
  'arrivals.html', 'builds.html', 'endurance.html',
  'evidence/blocks.csv', 'evidence/browser.json', 'evidence/historical-pairs.json',
  'evidence/input-receipt.json', 'evidence/linux.json', 'evidence/npm-comparison.json',
  'evidence/paced.json', 'evidence/processes.csv', 'evidence/published.json',
  'evidence/shop-summary.json'
]

// Reject unexpected inputs instead of copying a build directory containing SSR code,
// traces, source paths and precompressed sidecars. Only these public formats are used here.
const socialCards = new Set([...pages.slice(1), ...guides].map(path => '/og' + path + '.png'))
const publicFiles = [
  /^\/(?:migration\.md|start\.md|llms\.txt)$/,
  /^\/(apple-touch-icon\.png|benchmarks\.json|favicon\.ico|favicon\.svg|og\.png|record-picker\.zip|star\.svg)$/,
  /^\/create-bless-0\.1\.0-alpha\.1\.tgz$/,
  /^\/vessel-static-export\.zip$/,
  /^\/brands\/(?:nextjs-(?:black|white)|react-router-(?:dark|light)|tanstack)\.svg$/,
  /^\/river\/[\w-]+\.svg$/,
  /^\/sleeves\/[\w-]+\.svg$/,
  /^\/type\/[\w-]+(?:\.woff2|-LICENSE\.txt)$/
]

export function checkAsset({ path, file, kind }) {
  if (kind === 'asset') {
    assert.match(path, /^\/_bless\/(?:[\w-]+-[\w-]+\.(?:js|css)|routes-[a-f0-9]+\.json)$/)
    assert.equal(file, 'client/' + path.slice('/_bless/'.length))
  } else {
    assert.equal(kind, 'public')
    assert.ok(socialCards.has(path) || publicFiles.some(pattern => pattern.test(path)), 'Unexpected public file: ' + path)
    assert.equal(file, 'public' + path)
  }
}

async function render(origin, path, accept) {
  const response = await fetch(origin + path, {
    headers: { accept }, redirect: 'error', signal: AbortSignal.timeout(12000)
  })
  assert.equal(response.status, 200, path)
  const type = accept === navigation ? 'application/json' : 'text/html'
  assert.equal(response.headers.get('content-type')?.split(';')[0], type, path)
  assert.ok(!response.headers.has('set-cookie'), 'Refusing to publish a session-specific response for ' + path)
  return response.text()
}

async function prerender(stage, manifest) {
  const routes = new Map(manifest.routes.map(route => [route.pattern, route.browser]))
  assert.ok(!manifest.dev && manifest.routes.every(route => route.kind === 'page'))
  assert.deepEqual(new Set(routes.keys()), new Set([...pages, '/[guide]']), 'Review the static route list')
  mkdirSync(join(stage, '_pages'))

  // Load React in production mode. The Node adapter needs no native Blood executable.
  const { startRuntime } = await import('../packages/blessjs/src/runtime.mjs')
  const runtime = startRuntime({ directory: build, manifest, engine: 'node' })
  try {
    runtime.server.listen(0, '127.0.0.1')
    await once(runtime.server, 'listening')
    const origin = 'http://127.0.0.1:' + runtime.server.address().port
    for (const path of publicPaths) {
      const name = path === '/' ? 'home' : path.slice(1)
      assert.match(name, /^[a-z-]+$/)
      const html = await render(origin, path, 'text/html')
      const json = await render(origin, path, navigation)
      const embedded = html.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)
      assert.ok(embedded && html.includes('src="' + manifest.boot + '"'), 'Missing hydration entry for ' + path)
      const state = JSON.parse(json)
      assert.deepEqual(JSON.parse(embedded[1]), state, 'HTML and navigation data differ for ' + path)
      assert.equal(state.build, manifest.id)
      assert.equal(state.index, manifest.index)
      const isGuide = guides.includes(path)
      assert.deepEqual(state.route, routes.get(isGuide ? '/[guide]' : path), path)
      if (isGuide) assert.equal(state.data.path, path)
      const base = join(stage, '_pages', name)
      writeFileSync(base + '.html', html, { flag: 'wx' })
      writeFileSync(base + '.json', json, { flag: 'wx' })
    }
  } finally {
    await runtime.close()
  }
}

// Only list the public routes we just rendered. The report archive carries its own noindex header.
function writeSearchFiles(stage) {
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...publicPaths.map(path => '  <url><loc>' + siteOrigin + path + '</loc></url>'),
    '</urlset>',
    ''
  ].join('\n')
  writeFileSync(join(stage, 'sitemap.xml'), sitemap, { flag: 'wx' })
  writeFileSync(join(stage, 'robots.txt'), 'User-agent: *\nAllow: /\n\nSitemap: ' + siteOrigin + '/sitemap.xml\n', { flag: 'wx' })
}

async function exportDocs() {
  process.env.NODE_ENV = 'production'
  // The compiler inventories the PNGs and bundles the URLs into the client and server.
  const { renderSocialCards } = await import('./docs-social.mjs')
  await renderSocialCards()
  const { buildApp } = await import('../packages/blessjs/src/build.mjs')
  const { manifest } = await buildApp(docs)
  const stage = mkdtempSync(join(docs, '.bless/export-'))
  try {
    for (const asset of manifest.assets) {
      checkAsset(asset)
      const source = join(build, asset.file)
      const info = lstatSync(source)
      assert.ok(info.isFile() && info.size === asset.bytes, 'Invalid asset: ' + asset.path)
      const target = join(stage, asset.path)
      mkdirSync(dirname(target), { recursive: true })
      copyFileSync(source, target)
    }
    await prerender(stage, manifest)
    writeSearchFiles(stage)
    for (const file of reportFiles) {
      const source = join(docs, file === 'field.js' ? 'lib' : 'reports', file)
      assert.ok(lstatSync(source).isFile(), 'Invalid report: ' + file)
      const target = join(stage, 'benchmark-reports', file)
      mkdirSync(dirname(target), { recursive: true })
      if (file === 'report.css') {
        // Reuse the site's embedded font subsets in the shared, render-blocking stylesheet.
        const fonts = readFileSync(join(docs, 'app/fonts.css'), 'utf8')
        writeFileSync(target, fonts + '\n' + readFileSync(source, 'utf8'))
      } else {
        copyFileSync(source, target)
      }
    }
    // Replace the whole previous export so stale chunks and stray files cannot survive.
    const previous = lstatSync(dist, { throwIfNoEntry: false })
    if (previous) {
      assert.ok(previous.isDirectory() && lstatSync(join(dist, '_pages/home.html')).isFile(), 'Unexpected docs/dist')
      renameSync(dist, stage + '.old')
    }
    try { renameSync(stage, dist) } catch (error) {
      if (previous) renameSync(stage + '.old', dist)
      throw error
    }
    if (previous) rmSync(stage + '.old', { recursive: true })
    console.log('Exported Bless ' + manifest.id + ' to examples/docs/dist')
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

if (import.meta.main) await exportDocs()
