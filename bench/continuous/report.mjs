import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { read, save } from './suite.mjs'
import { analyze, median, verify } from './analysis.mjs'

export const names = { ssr:'Fresh HTML',json:'JSON API' }
const digits = (n,d=2) => n == null ? 'n/a' : n.toFixed(d)
const ms = n => n == null ? 'n/a' : digits(n/1000,3)
const percent = n => n == null ? 'n/a' : (n>0?'+':'') + digits(n,1) + '%'
const integer = n => Math.round(n).toLocaleString('en-US')

export function snapshot(summary) {
  const { series, sha, manifest, started, profile, status, host } = summary
  const pairs = summary.comparisons.map(({workload,candidate,against,status,delta}) =>
    ({workload,candidate,against,status,delta}))
  const metrics = summary.results.map(({workload,id,p50,p95,p99,rate,flags}) =>
    ({workload,id,p50,p95,p99,rate,flags}))
  return { series, sha, manifest, started, profile, status, arch:host.arch, pairs,metrics }
}

// Retain a bounded history. A changed workload, machine class, comparator lock,
// adapter, Node version or measurement implementation starts a new series.
export function historyFor(summary, previous=[]) {
  assert(Array.isArray(previous) && previous.length<=180,'Malformed previous history')
  const seen = new Set([summary.manifest])
  const history = []
  for (const item of previous) {
    assert.match(item.sha,/^[a-f0-9]{40}$/)
    assert.match(item.series,/^[a-f0-9]{64}$/)
    assert.match(item.manifest,/^[a-f0-9]{64}$/)
    assert(Number.isFinite(Date.parse(item.started)) && Array.isArray(item.metrics) && Array.isArray(item.pairs))
    if (seen.has(item.manifest) || item.profile !== summary.profile || item.arch !== summary.host.arch) continue
    if (Date.parse(item.started) >= Date.parse(summary.started)) continue
    seen.add(item.manifest)
    history.push(item)
  }
  history.sort((a,b)=>a.started.localeCompare(b.started))
  return [...history.slice(-179),snapshot(summary)]
}

export function changes(summary,history) {
  const earlier = history.filter(h=>h.series===summary.series && h.manifest!==summary.manifest && h.status!=='invalid')
  for (const pair of summary.comparisons) {
    const baseline = earlier.map(h=>h.pairs.find(p=>p.candidate===pair.candidate &&
      p.against===pair.against && p.workload===pair.workload))
      .filter(p=>p && ['measured','investigate','check trend'].includes(p.status) && Number.isFinite(p.delta) && p.delta > -100)
      .slice(-5).map(p=>100+p.delta)
    pair.historyCount = baseline.length
    pair.changePct = baseline.length>=3 && ['measured','investigate'].includes(pair.status)
      ? 100*((100+pair.delta)/median(baseline)-1) : null
    if (pair.changePct!=null && pair.changePct>=summary.policy?.slowdownPct) {
      const find = id => summary.results.find(r=>r.id===id && r.workload===pair.workload).p50ByRound
      const reference = find(pair.against)
      const times = find(pair.candidate)
      const expected = median(baseline)/100
      const worse = times.filter((time,i)=>{
        const target = expected*reference[i]
        return time-target>=summary.policy.slowdownUs && 100*(time/target-1)>=summary.policy.slowdownPct
      })
      if (worse.length/times.length>=summary.policy.roundAgreement) {
        pair.historyWarning = true
        pair.status = 'check trend'
        if (summary.status !== 'invalid') summary.status = 'investigate'
      }
    }
  }
  // historyFor took its snapshot before the trend checks. Preserve the final
  // readout and keep valid slow runs eligible for subsequent comparisons.
  const current = history.findIndex(h=>h.manifest===summary.manifest)
  if (current>=0) history[current]=snapshot(summary)
  return earlier.length
}

export function markdown(s,matched) {
  const p = s.policy
  const lines = [
    '## Vessel benchmarks | '+s.status,
    'Commit \`'+s.sha+'\` on '+s.host.os+' '+s.host.arch+' · '+s.host.cpu+' · Node '+s.host.node,
    '',
    `${s.profile} · ${s.rounds} rounds · ${s.settings.clients} clients · ${integer(s.requests)} timed requests · ${integer(s.failures)} failures`,
    '',
    ...(s.profile==='control' ? ['**Same-code control.** Two independently built copies of the same commit test for spurious alerts. Treat any difference as measurement variation.',''] : []),
    'These are same-machine observations. The load generator shares the host. No cross-machine significance is implied.',
    ''
  ]
  for (const workload of [...new Set(s.results.map(r=>r.workload))]) {
    lines.push('### '+names[workload],'','| Configuration | p50 ms | p95 ms | p99 ms | Valid/s | Failures | Notes |',
      '|:--|--:|--:|--:|--:|--:|:--|')
    for (const r of s.results.filter(r=>r.workload===workload)) {
      lines.push(`| ${s.labels[r.id]} | ${ms(r.p50)} | ${ms(r.p95)} | ${ms(r.p99)} | ${r.rate==null?'n/a':integer(r.rate)} | ${r.errors+r.invalid} | ${r.flags.join(', ')} |`)
    }
    lines.push('','| Candidate | Compared with | Paired p50 | Δ ms | Paired p95 | p50 ratio vs history | Readout |',
      '|:--|:--|--:|--:|--:|--:|:--|')
    for (const c of s.comparisons.filter(c=>c.workload===workload)) {
      lines.push(`| ${s.labels[c.candidate]} | ${s.labels[c.against]} | ${percent(c.delta)} | ${ms(c.absoluteUs)} | ${percent(c.tailDelta)} | ${percent(c.changePct)} | ${[c.status,...(c.reasons||[])].join(' ')} |`)
    }
    lines.push('')
  }
  lines.push('Lower latency is better. Negative paired changes favor the checkout. Rates and quantiles are medians of round summaries. p99 requires 1,000 valid responses per round.',
    '',`The alert threshold is a ${p.slowdownPct}% and ${p.slowdownUs} µs median slowdown vs the Vessel reference in at least ${100*p.roundAgreement}% of rounds. Noisy comparisons are flagged for review.`,
    '',`${matched} compatible earlier runs. History uses the median latency ratio from up to five prior comparable runs, with a minimum of three.`,
    ...(p.tailSlowdownPct ? ['','Review p95 changes above '+p.tailSlowdownPct+'% and '+p.tailSlowdownUs+' µs with the same agreement rule.'] : []),
    '', 'Series \`'+s.series.slice(0,16)+'\` · Evidence \`'+s.manifest.slice(0,16)+'\`')
  return lines.join('\n')+'\n'
}

export function render(evidence, output, previous) {
  const summary = analyze(verify(evidence))
  const history = historyFor(summary,previous ? read(previous) : [])
  const matched = changes(summary,history)
  const md = markdown(summary,matched)
  mkdirSync(output,{recursive:true})
  save(join(output,'summary.json'),summary)
  save(join(output,'history.json'),history)
  writeFileSync(join(output,'summary.md'),md,{flag:'wx'})
  dashboard(join(output,'index.html'), {summary,history})
  for (const pair of summary.comparisons) {
    if (pair.status==='investigate' || pair.historyWarning)
      console.log('::warning::Review '+pair.workload+' '+pair.candidate+' vs '+pair.against+
        ' p50 '+percent(pair.delta)+', p95 '+percent(pair.tailDelta)+', ratio change '+percent(pair.changePct))
  }
  if (summary.status==='noisy') console.log('::warning::Some comparisons were too noisy to evaluate. See the benchmark report.')
  console.log(`Replayed ${summary.requests} requests. ${summary.failures} failures. Status ${summary.status}.`)
  return summary
}

export function dashboard(output,dataSet) {
  const html = readFileSync(new URL('report.html',import.meta.url),'utf8')
  const data = JSON.stringify(dataSet).replaceAll('<','\\u003c')
  writeFileSync(output,html.replace('/*DATA*/null',()=>data),{flag:'wx'})
}
