// Use the same fresh-HTML series and framework labels as the homepage.
import { readFileSync } from 'node:fs'

export function responseChart({ metrics, frameworks }, mobile = false) {
  const latency = metrics.find(m => m.key === 'latency')
  const series = [
    ['vessel', 'favicon', 27],
    ['default', 'favicon', 27],
    ['next', 'brands/nextjs-white', 23],
    ['pages', 'brands/nextjs-white', 23],
    ['start', 'brands/tanstack', 22],
    ['router-node', 'brands/react-router-dark', 27],
    ['astro', 'brands/astro-light', 22],
    ['nuxt', 'brands/nuxt', 24],
    ['svelte', 'brands/svelte', 22],
    ['vite', 'brands/vite', 24]
  ]
  const rows = series.map(([id, asset, size]) => {
    const name = id === 'router-node' ? 'React Router' : frameworks[id].name
    const value = latency.values.find(row => row.id === id).value
    const icon = readFileSync('examples/docs/public/' + asset + '.svg', 'utf8').trim()
      .replace(/^[\s\S]*?<svg /, '<svg ')
      .replace(/ width="\d+" height="\d+"/, '')
      .replace(' x="0px" y="0px"', '')
      .replace(/(id="|url\(#)([\w-]+)/g, '$1' + id + '-$2')
      .replace('<svg ', `<svg x="${42 - size / 2}" y="${-size / 2}" width="${size}" height="${size}" `)
      .replace(/<style[^>]*>[\s\S]*?<\/style>/, '').replace('class="st0"', 'fill="#FF3E00"')
      .replace('#b10b32', '#ff7789')
    return { id, name, value, icon }
  })
  const max = Math.ceil(Math.max(...rows.map(row => row.value)) / 4) * 4
  const label = n => n.toFixed(latency.precision) + ' ' + latency.unit
  const results = rows.map(({ name, value }) => name + ' ' + label(value))
  const alt = 'Median response time across ' + latency.count + ' rounds. Lower is faster. ' +
    results.slice(0, -1).join(', ') + ' and ' + results.at(-1) + '.'
  const width = mobile ? 400 : 810
  const height = mobile ? 106 + rows.length * 58 : 108 + rows.length * 44
  const barWidth = mobile ? 344 : 408
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width * 1.5}" height="${height * 1.5}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
  <title id="title">Fresh HTML response time</title>
  <desc id="desc">${alt}</desc>
  <defs>
    <linearGradient id="accent"><stop stop-color="#ff516e"/><stop offset="1" stop-color="#ffa18b"/></linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="#130e11"/>
  <g font-family="system-ui, sans-serif" fill="#fff7f5" font-size="18" letter-spacing="-.4">
    <text x="29" y="${mobile ? 35 : 40}" font-size="${mobile ? 19 : 22}" font-weight="600">Fresh HTML · Median response time</text>
    <text x="${mobile ? 29 : 780}" y="${mobile ? 58 : 39}" font-size="16" text-anchor="${mobile ? 'start' : 'end'}" fill="#dabfc7">Lower is faster ↓</text>
    <path d="${mobile ? 'M29 73H372' : 'M29 62H781'}" stroke="#432e37"/>
${mobile ? '' : Array.from({ length: 5 }, (_, i) => `    <g transform="translate(${260 + i * 102} 0)">
      <path d="M0 76V${height - 40}" stroke="#49313a"${i ? ' stroke-dasharray="3 4"' : ''}/>
      <text y="${height - 18}" fill="#c3aab4" font-size="14" text-anchor="middle">${max * i / 4}</text>
    </g>`).join('\n')}
${rows.map(({ id, name, icon, value }, i) => `    <g transform="translate(0 ${mobile ? 102 + i * 58 : 94 + i * 44})">
      ${icon}
      <text x="68" y="6" font-weight="500">${name}</text>
      <rect x="${mobile ? 28 : 260}" y="${mobile ? 18 : -9}" width="${(barWidth * value / max).toFixed(2)}" height="${mobile ? 9 : 18}" fill="${id === 'vessel' ? 'url(#accent)' : '#a0828d'}"/>
      <text x="${width - 29}" y="6" text-anchor="end" font-family="ui-monospace, monospace" font-weight="600" fill="${id === 'vessel' ? '#ff8797' : '#fff7f5'}">${label(value)}</text>
    </g>`).join('\n')}
  </g>
</svg>
`
  return { svg, alt, median: label(rows[0].value) }
}
