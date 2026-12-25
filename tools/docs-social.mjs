// Run `node tools/docs-social.mjs` after changing the website titles or artwork.
// The published site serves these snapshots without needing Chrome at build time.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildSync } from 'esbuild'
import { chromium } from 'playwright'
import { chapters, headline, pickerTitle, selectorTitle } from '../examples/docs/lib/contents.ts'

const docs = join(import.meta.dirname, '../examples/docs')
const assets = join(docs, 'public')
const artwork = buildSync({
  entryPoints: [join(docs, 'lib/river.js')], bundle: true, write: false, globalName: 'art'
}).outputFiles[0].text
const svg = name => 'data:image/svg+xml;base64,' + readFileSync(join(assets, name + '.svg')).toString('base64')
const fonts = readFileSync(join(docs, 'app/fonts.css'), 'utf8')
// Use the landing page's illustrations where available, with matching reliefs
// for the three guides that have no feature on the homepage.
const reliefs = {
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
  ...chapters.map((chapter, i) => ({ ...chapter, section: 'Guide / ' + String(i + 1).padStart(2, '0') })),
  { path: '/example', title: pickerTitle, section: 'Live example', label: 0 },
  { path: '/listen', title: selectorTitle, section: 'Live example', label: 1 }
]
const images = {}
mkdirSync(join(assets, 'og'), { recursive: true })
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, colorScheme: 'dark' })
  await page.setContent(`<!doctype html><style>
    ${fonts}
    body { margin:0; background:#0f0c0e; color:#fff7f5; overflow:hidden }
    canvas { position:absolute; right:0; width:840px; height:672px; top:-21px;
      mask-image:linear-gradient(90deg,transparent 5%,black 58%);
      background:radial-gradient(ellipse at 66% 50%,#8f162c,#420b1e 44%,#0f0c0e 78%) }
    .home canvas { width:1200px; height:900px; top:-76px; mask-image:none; background:none }
    header { display:flex; align-items:center; gap:11px; font:560 44px/1 Sora; letter-spacing:-.056em }
    header img { width:46px; margin-left:-4px }
    main { position:absolute; inset:0 0 0 78px; display:flex; flex-direction:column; justify-content:center }
    h1 { margin:18px 0 0 -3px; font:550 80px/1.045 Sora; letter-spacing:-.06em; white-space:pre; width:max-content }
    small { font:500 22px/1 PlexMono; text-transform:uppercase; color:#ff8795; letter-spacing:.07em; margin-top:60px }
    .home small, [hidden] { display:none }
    .home h1 { margin-top:44px; font-size:78px }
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
  <main><header><img src="${svg('favicon')}">Vessel</header><small></small><h1></h1></main>`)
  await page.addScriptTag({ content: artwork })
  for (const [index, { path, title, section, label }] of cards.entries()) {
    const record = label == null ? null : svg('river/label-' + label)
    await page.evaluate(async ({ path, title, section, record, index, relief }) => {
      document.body.className = path === '/' ? 'home' : ''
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
      if (heading.offsetWidth > 600) {
        const size = parseFloat(getComputedStyle(heading).fontSize)
        heading.style.fontSize = Math.floor(600 * size / heading.offsetWidth) + 'px'
      }
      const canvas = document.querySelector('canvas')
      const symbols = { '/start': 'ship', '/migration': 'react', '/routing': 'route', '/data': 'typed', '/deployment': 'ship' }
      // Sample a different frame of the site's artwork on each page.
      const t = art.initialTime + index * 500
      art.illustration(canvas, path === '/' ? 'hero' : 'blood', false)(t)
      if (symbols[path]) {
        const ctx = canvas.getContext('2d')
        ctx.setTransform(2, 0, 0, 2, 554, 336)
        art.drawSymbol(ctx, symbols[path], t, 0, 0, path === '/deployment' ? 0.5 : 0)
      }
    }, { path, title, section, record, index, relief: reliefs[path] ?? '' })
    const file = path === '/' ? '/og.png' : '/og' + path + '.png'
    const png = await page.screenshot({ path: join(assets, file) })
    images[path] = file + '?v=' + createHash('sha256').update(png).digest('hex').slice(0, 12)
  }
  writeFileSync(join(docs, 'lib/social-images.json'), JSON.stringify(images, null, 2) + '\n')
} finally {
  await browser.close()
}
