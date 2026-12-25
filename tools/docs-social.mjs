// The docs exporter runs this before compilation. Run directly to refresh every card locally.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildSync } from 'esbuild'
import { chromium } from 'playwright'
import { studies } from '../examples/docs/lib/studies.ts'
import { benchmarkPage, changelog, chapters, headline, pickerTitle, selectorTitle } from '../examples/docs/lib/contents.ts'

const docs = join(import.meta.dirname, '../examples/docs')
const assets = join(docs, 'public')
const artwork = buildSync({
  absWorkingDir: docs, entryPoints: [join(docs, 'lib/river.js')], bundle: true, write: false, globalName: 'art'
}).outputFiles[0].text
const svg = name => 'data:image/svg+xml;base64,' + readFileSync(join(assets, name + '.svg')).toString('base64')
const fonts = readFileSync(join(docs, 'app/fonts.css'), 'utf8')
// Use the landing page's illustrations where available, with matching reliefs for other pages.
const reliefs = {
  [changelog.path]: `
    <circle cy="6" r="80" fill="url(#edge)"/>
    <circle cy="-4" r="80" fill="url(#cream)"/>
    <g transform="translate(0 -4)" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <circle r="68" fill="url(#glass)"/>
      ${Array.from({ length: 12 }, (_, i) =>
        `<path transform="rotate(${i * 30})" d="M0 -58v7" stroke="#fff0dc" stroke-width="3"/>`
      ).join('')}
      <path d="M0 -35V0L31 19" stroke="#78001c" stroke-width="9" transform="translate(0 3)"/>
      <path d="M0 -35V0L31 19" stroke="#fff0dc" stroke-width="8"/>
      <circle r="7" fill="url(#cream)"/>
    </g>`,
  '/cache': [50, 0, -50].map(y => `
    <g transform="translate(0 ${y})">
      <path fill="url(#edge)" d="M-77 -15v30a77 30 0 0 0 154 0v-30Z"/>
      <path fill="none" stroke="#ff897a" d="M-77 6a77 30 0 0 0 154 0M-77 10a77 30 0 0 0 154 0"/>
      <ellipse cy="-15" rx="77" ry="30" fill="url(#cream)"/>
      <circle cx="-42" cy="21" r="2.7" fill="#fffad4"/>
    </g>`).join(''),
  '/debugging': `
    <g transform="rotate(-43)">
      <rect x="-12" y="20" width="24" height="89" rx="10" fill="url(#edge)"/>
      <path stroke="#ffccb2" d="M-12 46h24m-24 4h24m-24 4h24"/>
    </g>
    <circle cx="-18" cy="-13" r="65" fill="url(#edge)"/>
    <circle cx="-18" cy="-20" r="65" fill="url(#cream)"/>
    <circle cx="-18" cy="-20" r="52" fill="url(#glass)"/>
    <path fill="none" stroke="#fff3d9" stroke-width="5" d="M-39 -32l-13 12 13 12m42-24 13 12L3-8m-15-31-12 38"/>`,
  '/benchmarks': [42, 88, 126].map((height, i) => `
    <g transform="translate(${(i - 1) * 58} ${69 - i * 13})">
      <path fill="url(#edge)" d="M-25 0l25 13 25-13v-${height}h-50Z"/>
      <path fill="#78001c" opacity=".7" d="M0 13l25-13v-${height}h-25Z"/>
      <path transform="translate(0 -${height})" fill="url(#cream)" d="M-25 0l25 13 25-13-25-13Z"/>
      <path fill="none" stroke="#ff9486" d="M-25 -6l25 13 25-13m-50-4 25 13 25-13"/>
    </g>`).join('')
}
const cards = [
  { path: '/', title: headline.join('\n') },
  ...[...chapters, benchmarkPage].map(({ path, title }) => ({ path, title, guide: true })),
  { path: '/example', title: pickerTitle, section: 'Live example', label: 0 },
  { path: '/listen', title: selectorTitle, section: 'Live example', label: 1 },
  { path: changelog.path, title: changelog.title, guide: true },
  ...studies.map(({ path, title }) => ({ path, title, guide: true }))
]
const manifest = join(docs, 'lib/social-images.json')
const output = path => path === '/' ? '/og.png' : '/og' + path + '.png'
const digest = value => createHash('sha256').update(value).digest('hex').slice(0, 12)
const logo = svg('favicon')
const source = digest(JSON.stringify([
  cards, logo, fonts, artwork, svg('river/record'), svg('river/label-0'), svg('river/label-1'),
  readFileSync(import.meta.filename, 'utf8')
]))

// A normal local checkout can reuse the committed cards without installing Chrome.
// A new title, updated artwork or missing image invalidates the snapshots.
function current() {
  if (!existsSync(manifest)) return false
  const cached = JSON.parse(readFileSync(manifest, 'utf8'))
  return cached.source === source && cards.every(({ path }) => {
    const file = output(path)
    const png = join(assets, file)
    return existsSync(png) && cached.images[path] === file + '?v=' + digest(readFileSync(png))
  })
}

async function launchOptions() {
  if (process.env.CHROME) return { executablePath: process.env.CHROME }
  if (process.env.VERCEL === '1' && process.platform === 'linux') {
    const renderer = await import('./docs-chromium/launch.mjs')
    return renderer.launchOptions()
  }
  return { channel: 'chrome' }
}

export async function renderSocialCards({ all = false } = {}) {
  for (const { path } of cards) {
    if (!/^\/(?:[a-z0-9-]+|benchmarks\/alpha-\d+)?$/.test(path)) throw new Error('Invalid social card path: ' + path)
  }
  if (!all && process.env.VERCEL !== '1' && current()) return
  mkdirSync(join(assets, 'og/benchmarks'), { recursive: true })
  const browser = await chromium.launch(await launchOptions())
  try {
    const images = await render(browser, all)
    if (all) await renderBanner(browser)
    writeFileSync(manifest, JSON.stringify({ source, images }, null, 2) + '\n')
    console.log('Rendered ' + (all ? cards : cards.filter(card => card.guide)).length + ' social cards from their page titles')
  } finally {
    await browser.close()
  }
}

async function cardPage(browser, viewport, deviceScaleFactor = 1) {
  const page = await browser.newPage({ viewport, deviceScaleFactor, colorScheme: 'dark' })
  await page.setContent(`<!doctype html><style>
    ${fonts}
    body { margin:0; background:#0f0c0e; color:#fff7f5; overflow:hidden }
    canvas { position:absolute; right:0; width:840px; height:672px; top:-21px;
      mask-image:linear-gradient(90deg,transparent 5%,black 58%);
      background:radial-gradient(ellipse at 66% 50%,#8f162c,#420b1e 44%,#0f0c0e 78%) }
    .home canvas { width:1200px; height:900px; top:-76px; mask-image:none; background:none }
    header { display:flex; align-items:center; gap:11px; font:560 44px/1 Sora; letter-spacing:-.056em }
    header img { width:46px; margin-left:-4px }
    main { position:absolute; inset:0 0 0 78px; display:flex; flex-direction:column; justify-content:center; transform:translateY(16px) }
    h1 { margin:18px 0 0 -3px; font:550 80px/1.12 Sora; letter-spacing:-.06em; white-space:pre; width:max-content }
    small { font:500 22px/1 Paper Mono; text-transform:uppercase; color:#ff8795; letter-spacing:.07em; margin-top:60px }
    small:empty, [hidden] { display:none }
    small:empty + h1 { margin-top:44px }
    .home h1 { font-size:78px }
    .guide h1 { font-size:86px; width:600px; white-space:normal; text-wrap:balance; hyphens:none; overflow-wrap:anywhere }
    svg { position:absolute; width:400px; right:86px; top:115px }
    figure { position:absolute; margin:0; width:415px; right:66px; top:108px; filter:drop-shadow(0 20px 30px #10040999) }
    figure img { display:block; width:100% }
    figure img + img { position:absolute; width:32.33%; inset:33.835%; border-radius:50% }
  </style>
  <canvas></canvas>
  <svg viewBox="-100 -100 200 200" stroke="#ffb7a4" stroke-width=".7" stroke-linejoin="round">
    <defs>
      <linearGradient id="cream" x2=".3" y2="1"><stop stop-color="#fffef8"/><stop offset="1" stop-color="#ff8a84"/></linearGradient>
      <linearGradient id="edge"><stop stop-color="#ff8c76"/><stop offset=".48" stop-color="#ed1237"/><stop offset=".83" stop-color="#79001e"/><stop offset="1" stop-color="#ff3853"/></linearGradient>
      <linearGradient id="glass" x2=".65" y2="1"><stop stop-color="#ff8574"/><stop offset=".5" stop-color="#ac0525"/><stop offset="1" stop-color="#48041a"/></linearGradient>
    </defs>
    <g id="relief"></g>
  </svg>
  <figure hidden><img src="${svg('river/record')}"><img></figure>
  <main><header><img src="${logo}">Vessel</header><small></small><h1></h1></main>`)
  await page.addScriptTag({ content: artwork })
  await page.locator('header img').evaluate(img => img.decode())
  return page
}

// PUBLIC-ALPHA.md uses a wide, double-resolution version of the homepage card.
async function renderBanner(browser) {
  const page = await cardPage(browser, { width: 1088, height: 246 }, 2)
  await page.addStyleTag({ content: `
    .home canvas { width:100%; top:-184px }
    main { left:54px; transform:none }
    header { font-size:26px; gap:7px }
    header img { width:26px; margin-left:-1px }
    .home small:empty + h1 { margin:20px 0 0 -1px; font-size:44px; line-height:1.2 }
  ` })
  await page.evaluate(async title => {
    document.body.className = 'home'
    document.querySelector('h1').textContent = title
    await document.fonts.ready
    art.illustration(document.querySelector('canvas'), 'hero', false)(art.initialTime)
  }, headline.join('\n'))
  await page.screenshot({ path: join(docs, '../../docs/vessel.png') })
}

async function render(browser, all) {
  const images = {}
  const page = await cardPage(browser, { width: 1200, height: 630 })
  for (const [index, { path, title, section, label, guide }] of cards.entries()) {
    const file = output(path)
    // A documentation build leaves the separate homepage and demo artwork intact.
    if (!all && !guide) {
      images[path] = file + '?v=' + digest(readFileSync(join(assets, file)))
      continue
    }
    const record = label == null ? null : svg('river/label-' + label)
    await page.evaluate(async ({ path, title, section, record, index, relief }) => {
      document.body.className = path === '/' ? 'home' : record ? 'example' : 'guide'
      document.querySelector('#relief').innerHTML = relief
      document.querySelector('small').textContent = section ?? ''
      const heading = document.querySelector('h1')
      heading.textContent = title
      heading.style.fontSize = ''
      const figure = document.querySelector('figure')
      figure.hidden = !record
      if (record) {
        figure.lastElementChild.src = record
        await figure.lastElementChild.decode()
      }
      await document.fonts.ready
      if (document.body.className === 'guide') {
        // Keep titles legible at thumbnail sizes, with up to three balanced lines.
        const words = document.createRange()
        words.selectNodeContents(heading)
        const maxLines = title.length < 16 ? 1 : 3
        for (let size = 86; size >= 40; size -= 2) {
          heading.style.fontSize = size + 'px'
          if (words.getClientRects().length <= maxLines && heading.offsetHeight <= 276) break
        }
        if (words.getClientRects().length > 3 || heading.offsetHeight > 276 || heading.scrollWidth > 600) throw new Error('Card title will not fit: ' + title)
      } else if (heading.offsetWidth > 600) {
        const size = parseFloat(getComputedStyle(heading).fontSize)
        heading.style.fontSize = Math.floor(600 * size / heading.offsetWidth) + 'px'
      }
      const canvas = document.querySelector('canvas')
      const symbols = { '/start': 'ship', '/migration': 'react', '/routing': 'route', '/data': 'rack', '/rendering': 'react', '/deployment': 'ship' }
      // Sample a different frame of the site's artwork on each page.
      const t = art.initialTime + index * 500
      art.illustration(canvas, path === '/' ? 'hero' : 'blood', false)(t)
      if (symbols[path]) {
        const ctx = canvas.getContext('2d')
        ctx.setTransform(2, 0, 0, 2, 554, 336)
        art.drawSymbol(ctx, symbols[path], t, 0, 0, path === '/deployment' ? 0.5 : 0)
      }
    }, { path, title, section, record, index, relief: reliefs[path.startsWith('/benchmarks/') ? '/benchmarks' : path] ?? '' })
    const png = await page.screenshot({ path: join(assets, file) })
    images[path] = file + '?v=' + digest(png)
  }
  return images
}

if (import.meta.main) await renderSocialCards({ all: true })
