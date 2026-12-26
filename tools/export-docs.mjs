// Build the docs with the pinned npm SDK and stage a separate public directory.
import assert from 'node:assert/strict'
import { build as buildApp, serve } from '../tests/support.mjs'
import { copyFileSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { checkDocsSdk, docs, version, vessel } from './docs-sdk.mjs'
import { studies } from '../examples/docs/lib/studies.ts'
import { benchmarkPage, changelog, chapters, siteOrigin } from '../examples/docs/lib/contents.ts'

const build = join(docs, '.vessel/build')
const dist = join(docs, 'dist')
const pages = ['/', '/example', '/listen', changelog.path, benchmarkPage.path]
const guides = chapters.map(chapter => chapter.path)
const history = studies.map(study => study.path)
const publicPaths = [...pages, ...guides, ...history]
const navigation = 'application/vnd.vessel+json'

// These snapshots stay out of the client route index and guide search.
// Publish individual files only. The working studies also contain private logs.
export const reportFiles = [
  'report.css', 'report.js', 'field.js', 'archive.css', 'comparison.css', 'runtime.css',
  'alpha-15.html', 'alpha-15.css', 'alpha-15.js',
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
const socialCards = new Set(publicPaths.slice(1).map(path => '/og' + path + '.png'))
const markdown = new Set([...guides, benchmarkPage.path].map(path => path + '.md'))
const studyFiles = new Set(studies.flatMap(study => [study.download, study.cloudDownload].filter(Boolean)))
const publicFiles = [
  /^\/llms\.txt$/,
  /^\/(apple-touch-icon\.png|benchmarks\.json|benchmark-cloud\.json|delivery\.json|favicon\.ico|favicon\.svg|og\.png|record-picker\.zip|star\.svg)$/,
  /^\/create-bless-0\.1\.0-alpha\.1\.tgz$/,
  /^\/vessel-static-export\.zip$/,
  /^\/brands\/(?:nextjs-(?:black|white)|react-router-(?:dark|light)|tanstack|astro-(?:dark|light)|svelte|nuxt|vite)\.svg$/,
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
    assert.ok(socialCards.has(path) || studyFiles.has(path) || markdown.has(path) || publicFiles.some(pattern => pattern.test(path)), 'Unexpected public file: ' + path)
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
  assert.deepEqual(new Set(routes.keys()), new Set([...pages, '/[guide]', '/benchmarks/[study]']), 'Review the static route list')
  mkdirSync(join(stage, '_pages/benchmarks'), { recursive: true })

  // Run the same CLI an app installs. The static export needs no native host.
  const runtime = await serve(docs, { engine: 'node', bin: vessel })
  try {
    const origin = runtime.url
    for (const path of publicPaths) {
      const name = path === '/' ? 'home' : path.slice(1)
      assert.match(name, /^(?:[a-z-]+|benchmarks\/alpha-\d+)$/)
      const html = await render(origin, path, 'text/html')
      const json = await render(origin, path, navigation)
      const embedded = html.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)
      assert.ok(embedded && html.includes('src="' + manifest.boot + '"'), 'Missing hydration entry for ' + path)
      const state = JSON.parse(json)
      assert.deepEqual(JSON.parse(embedded[1]), state, 'HTML and navigation data differ for ' + path)
      assert.equal(state.build, manifest.id)
      assert.equal(state.index, manifest.index)
      const pattern = guides.includes(path) ? '/[guide]' : history.includes(path) ? '/benchmarks/[study]' : path
      assert.deepEqual(state.route, routes.get(pattern), path)
      if (pattern !== path) assert.equal(state.data.path, path)
      const base = join(stage, '_pages', name)
      writeFileSync(base + '.html', html, { flag: 'wx' })
      writeFileSync(base + '.json', json, { flag: 'wx' })
    }
  } finally {
    await runtime.stop()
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
  checkDocsSdk()
  process.env.NODE_ENV = 'production'
  // The compiler inventories the PNGs and bundles the URLs into the client and server.
  const { renderSocialCards } = await import('./docs-social.mjs')
  await renderSocialCards()
  buildApp(docs, process.env, vessel)
  const manifest = JSON.parse(readFileSync(join(build, 'manifest.json'), 'utf8'))
  const stage = mkdtempSync(join(docs, '.vessel/export-'))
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
        // Share the site's typography and controls with the static reports.
        const shared = ['fonts.css', 'controls.css'].map(name => readFileSync(join(docs, 'app', name), 'utf8'))
        writeFileSync(target, [...shared, readFileSync(source, 'utf8')].join('\n'))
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
    console.log('Exported Vessel ' + version + ' build ' + manifest.id + ' to examples/docs/dist')
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

if (import.meta.main) await exportDocs()
