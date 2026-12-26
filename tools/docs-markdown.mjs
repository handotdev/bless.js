// The setup handoff in start.md is intentionally shorter than the human tutorial.
// Generate the other chapters from the same sections, listings and links as the site.
import { studies } from '../examples/docs/lib/studies.ts'
import { adjacentGuides, benchmarkPage, guideGroups, siteOrigin } from '../examples/docs/lib/contents.ts'
import { format, median } from '../examples/docs/lib/trial-stats.ts'

export function guideIndex() {
  const groups = guideGroups.map(group => {
    const entries = group.pages.map(page => '- [' + page.title + '](' + siteOrigin + page.path + '.md) ' + page.hint)
    return '## ' + group.title + '\n\n' + entries.join('\n')
  })
  return [
    '# Vessel',
    '> A React framework with file-based routing, server loaders and same-page form actions.',
    'Choose the guide for the task. For an existing Vessel app, check its installed version and scripts before making changes.',
    ...groups,
    '## Performance\n\n- [Benchmarks](' + siteOrigin + benchmarkPage.path + '.md) ' + benchmarkPage.hint,
    '## Releases\n\n- [Changelog](' + siteOrigin + '/changelog) Review release notes before an upgrade.\n- [Upgrade an app](' + siteOrigin + '/start#upgrade) Check the version and verify the new build.'
  ].join('\n\n') + '\n'
}

function table(headings, rows) {
  const line = cells => '| ' + cells.map(cell => String(cell).replaceAll('|', '\\|')).join(' | ') + ' |'
  return [line(headings), line(headings.map(() => '---')), ...rows.map(line)].join('\n')
}

function listing(example) {
  const lang = example.terminal ? 'sh' : example.file === 'Browser console' ? 'js'
    : example.file.endsWith('.json') ? 'json' : example.file.endsWith('.ts') ? 'ts' : 'tsx'
  const label = example.file === 'Terminal' ? '' : '### ' + example.file + '\n\n'
  return label + '```' + lang + '\n' + example.source + '\n```'
}

// Plain text readers cannot switch trials in the charts. Include both runs
// and the same 32-client comparisons as the guide, with links to the raw rounds.
function measurements({ study, table: workload }, { release, frameworks, studies }) {
  if (study === 'scripts') {
    const rows = release.initial.flatMap(page => page.values.map(row => [
      page.label, (row.id === 'vessel' ? 'Vessel' : 'Next.js') + ' ' + row.version,
      format(row.value, 0), format(row.inline, 0), format(row.html, 0)
    ]))
    return table(['Page', 'Framework', 'External JS (B)', 'Inline (B)', 'HTML (B)'], rows) +
      '\n\nExternal scripts use compressed response sizes. Uncompressed HTML includes the inline bytes.'
  }
  if (study === 'timing') {
    const rows = release.reads.flatMap((run, i) => run.flatMap(block => block.rows.map(row => [
      i + 1, block.clients, row.name, format(row.rate, 0), format(row.p50, 3), format(row.p95, 3), format(row.p99, 3)
    ])))
    return table(['Run', 'Clients', 'Server', 'Pages/s', 'p50 ms', 'p95 ms', 'p99 ms'], rows)
  }
  if (study === 'package') {
    return table(['vessel-react', 'Compressed bytes'], release.packages.map(pkg => [pkg.version, format(pkg.compressed, 0)]))
  }
  const result = studies.find(s => s.key === workload && s.clients === 32)
  const rows = result.series.map(row => {
    const framework = frameworks[row.id]
    const version = row.id === 'vessel' ? result.vesselVersion : framework.version
    return [framework.name + ' ' + version, format(median(row.median), 2), format(median(row.end), 2),
      format(median(row.rate), 0), format(median(row.cpu), 1), format(median(row.rss), 1)]
  })
  return table(['Server', 'Median (ms)', 'p95 (ms)', 'Requests/s', 'CPU (µs/req)', 'Memory (MiB)'], rows) +
    '\n\n32 clients · ' + result.rounds + ' rounds · ' + format(result.samples, 0) + ' requests per server per round'
}

export function guideMarkdown(page) {
  const url = siteOrigin + page.path
  const absolute = line => line.replaceAll('](/', '](' + siteOrigin + '/').replaceAll('](#', '](' + url + '#')
  const blocks = [
    '# ' + (page.path === '/migration' ? 'Migrate a React app to Vessel' : page.title),
    page.hint,
    '[Interactive guide](' + url + ') · [All guides](' + siteOrigin + '/llms.txt)'
  ]
  for (const s of page.sections) {
    blocks.push('## ' + s.title, ...s.text.map(absolute))
    if (s.prompt) blocks.push('```text\n' + s.prompt + '\n```')
    for (const topic of s.topics ?? []) blocks.push('### ' + topic.title, ...topic.text.map(absolute))
    if (s.comparison) blocks.push(table(s.comparison.headings, s.comparison.rows))
    if (s.paths) blocks.push(table(['File', 'URL'], s.paths.map(row => row.map(value => '`' + value + '`'))))
    for (const example of s.examples ?? []) blocks.push(listing(example))
    if (s.after) blocks.push(absolute(s.after))
  }
  const { next } = adjacentGuides(page.index)
  if (next) blocks.push('[Next guide · ' + next.title + '](' + siteOrigin + next.path + '.md)')
  return blocks.join('\n\n') + '\n'
}

export function benchmarkMarkdown(page) {
  const url = siteOrigin + page.path
  const absolute = line => line.replaceAll('](/', '](' + siteOrigin + '/').replaceAll('](#', '](' + url + '#')
  const blocks = [
    '# ' + page.title, page.hint,
    '[Interactive report](' + url + ') · [All guides](' + siteOrigin + '/llms.txt)',
    'The charts show medians for the listed versions. Lower is better for times, memory and bytes. Throughput counts completed requests per second.',
  ]
  for (const group of page.groups) {
    blocks.push('## ' + group.title, group.caption)
    for (const section of group.sections) {
      if (section.title) blocks.push('### ' + section.title)
      for (const line of section.text ?? []) blocks.push(absolute(line))
      for (const chart of section.latest ?? section.charts ?? []) {
        const rows = chart.values.map(row => {
          const framework = (section.latest ? page.latest.frameworks : page.frameworks)[row.id]
          return [framework.name, row.version ?? framework.version, format(row.value, chart.precision)]
        })
        blocks.push((section.title ? '#### ' : '### ') + chart.label, chart.detail,
          table(['Framework', 'Version', chart.unit], rows))
      }
      if (section.download) blocks.push('[' + section.download.label + '](' + siteOrigin + section.download.path + ')')
      if (section.explorer) {
        blocks.push('[Compare server tests and individual rounds](' + url + '#' + section.id + ')')
      }
      if (section.comparison) blocks.push(table(section.comparison.headings, section.comparison.rows))
      if (section.cloud) {
        for (const name of ['registered', 'expanded', 'defaultPair']) {
          const panel = page.cloud[name]
          const primary = panel.cells.find(c => c.key === 'all')
          const server = row => {
            const id = row.id === 'prior' ? 'vessel' : row.id
            const framework = page.trials.frameworks[id]
            const version = row.id === 'prior' ? page.cloud.previous : framework.version
            return [framework.name + ' ' + version, ...['p50', 'p95', 'p99'].map(k => format(row[k], 3)), format(row.rate, 0)]
          }
          blocks.push('#### ' + ({ registered: 'React servers', expanded: 'Additional frameworks', defaultPair: 'Vessel by release' })[name],
            panel.pairs + ' pairs · ' + panel.rounds + ' rounds · ' + panel.seconds + ' seconds per server per round',
            table(['Server', 'p50 ms', 'p95 ms', 'p99 ms', 'Req/s'], primary.servers.map(server)))
        }
        blocks.push('[Download anonymous cloud results (JSON)](' + siteOrigin + '/benchmark-cloud.json)')
      }
      if (section.sizes) for (const panel of section.sizes) {
        blocks.push('#### ' + panel.label, table(['Configuration', ...panel.columns.map(c => c + ' ' + panel.unit)],
          panel.rows.map(r => [page.trials.frameworks[r.id].name, ...r.values.map(v => format(v / panel.divisor, 3))])))
      }
      if (section.followup) {
        for (const view of section.followup) {
          const rows = view.rows.map(row => [row.name + ' ' + row.version,
            ...row.metrics.map(([v], i) => format(v, view.columns[i] === 'Valid req/s' ? 0 : view.columns[i] === 'RSS MiB' ? 1 : 3))])
          blocks.push('#### ' + view.name, ...(view.detail ? [view.detail] : []), table(['Configuration', ...view.columns], rows))
        }
        const [kind, version] = section.id.split('-')
        const platform = kind === 'linux' ? 'Linux' : 'macOS'
        blocks.push('[Download alpha.' + version + ' measurements on ' + platform + ' (JSON)](' + siteOrigin + '/benchmarks-' + section.id + '.json)')
      }
      if (section.changes) blocks.push('[Explore matched release comparisons](' + url + '#' + section.id + ')')
      if (section.study || section.table) blocks.push(measurements(section, page.trials))
      if (section.after) blocks.push(absolute(section.after))
    }
  }
  blocks.push('[Download catalog data (JSON)](' + siteOrigin + '/benchmarks.json) · [Download record data (JSON)](' + siteOrigin + '/delivery.json)')
  blocks.push('## Earlier studies', studies.map(s =>
    '- [Vessel ' + s.version + ' · ' + s.topic + '](' + siteOrigin + s.path + ') ' + s.hint +
    ' [Data](' + siteOrigin + s.download + ')' +
    (s.cloudDownload ? ' [Cloud data](' + siteOrigin + s.cloudDownload + ')' : '')).join('\n'))
  return blocks.join('\n\n') + '\n'
}
