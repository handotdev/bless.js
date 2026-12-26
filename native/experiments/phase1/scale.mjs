// Cold public-page build comparison. Timings include the real CLI but
// exclude package extraction, project setup and the OS process meter.
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { load, median } from './report.mjs'

const revision = '4d635183c77cf0a735fef7eb99f24f407d7f5f2a'
const control = 'sha512-+IkT9siY/o8s/XLu/2awQQBl/PPJQ9dyoogjBqMA/HBOHM7x+VXgAHVAT/p4l8Usd73Wraxe315c3zJPk+el4w=='
const archive = 'sha512-kYxWsylR7f4O0e/M1q34vrykiLYf7JOm97b9wXh1PGPnngZz5jKK+nAIi7aH74qB6lrM2e9kwy0ltDUCdtFQbQ=='

export function validateScale(data) {
  assert.deepEqual([data.target,data.count,data.rounds,data.rows.length],['darwin-arm64',10000,4,8])
  assert.equal(data.revision,revision)
  assert.equal(data.control,control)
  assert.equal(data.integrity,archive)
  assert.equal(data.driver,'3b5a4c39fd032ad7311411c48455158e1edd22c8f6dc08aa570889f1a2710581')
  assert.equal(data.support,'b22237c7765d646260a3077009ef6148b606af16c0cf4228c3b766b74c673c59')
  const time = n=>assert.ok(Number.isFinite(n) && n>0)
  for (const [index,row] of data.rows.entries()) {
    const round = Math.floor(index/2)+1
    assert.equal(row.round,round)
    assert.equal(row.kind,index%4===0 || index%4===3?'archive':'files')
    assert.deepEqual(row.order,round%2===1?['blood','node']:['node','blood'])
    assert.equal(row.bytes,4136670)
    time(row.ms)
    for (const engine of row.order) {
      const r=row[engine]
      assert.equal(r.processes,engine==='blood'?2:1)
      assert.equal(r.clones,row.kind==='archive'?1:data.count*2)
      assert.equal(r.requests,data.count*2+Math.ceil(data.count/240)+1)
      for (const key of ['start','rss','checked','rssAfter','stop']) time(r[key])
    }
  }
}

export function scaleReport(data=load('scale')) {
  validateScale(data)
  const number = value=>value.toLocaleString('en-US',{maximumFractionDigits:2})
  const values = (kind,fn)=>data.rows.filter(r=>r.kind===kind).map(fn)
  const row = (label,fn)=>{
    const before=values('files',fn), after=values('archive',fn)
    const faster=after.filter((value,i)=>value<before[i]).length
    return '| '+[label,number(median(before)),number(median(after)),faster+'/'+data.rounds].join(' | ')+' |'
  }
  const reads = data.rows.reduce((n,r)=>n+r.blood.requests+r.node.requests,0)
  return [
    '# Ten thousand public pages in a dynamic app',
    '',
    'Four paired rounds on '+data.cpu+' with Node '+data.node+'. The first Phase 1 implementation pinned 20,000 files. The revised build stores HTML and navigation data in a single private archive. Startup also avoids rebuilding the page index inside the renderer. This comparison measures the combined change. Both versions reuse the same standalone runtime packages.',
    '',
    '| Median measurement | Separate files | One archive | Rounds lower |',
    '| --- | ---: | ---: | ---: |',
    row('Clean production build, ms',r=>r.ms),
    ...[['blood','Default'],['node','Direct Node']].flatMap(([key,name])=>[
      row(name+' startup, ms',r=>r[key].start),
      row(name+' initial RSS, MiB',r=>r[key].rss),
      row(name+' check all paths, ms',r=>r[key].checked),
      row(name+' RSS after reads, MiB',r=>r[key].rssAfter),
      row(name+' shutdown, ms',r=>r[key].stop)
    ]),
    '',
    'The [driver](../../../bench/delivery-scale.mjs) verified '+number(reads)+' responses. The fixture lists 10,000 articles with '+number(data.rows[0].bytes)+' bytes of uncompressed output per build. Each adapter must serve the correct HTML and navigation data for every article, then honor a live loader for 42 cookie reads and one unlisted article. Check time includes client assertions on loopback. The RSS sum includes shared pages more than once.',
    '',
    'Each pair uses fresh projects, the same React source, and both serving adapters on the same output. Build order and adapter order alternate. Startup spans process spawn through the first advertised address. Shutdown spans TERM through exit, with private directory cleanup checked afterward. OS caches stay warm. This measures small articles on one local filesystem.',
    '',
    '## Reproduce',
    '',
    'Use [the package instructions](../../../tools/npm/README.md) to produce local `0.2.0-alpha.19` previews at `0ba35cf` and `'+revision+'`. Preserve the first SDK tarball as `.work/files.tgz` in the second checkout, then measure there.',
    '',
    '```sh',
    'npm run bench:scale -- check-pages 10000 4 .work/files.tgz',
    '```',
    '',
    'The command writes new measurements to `.work/delivery/check-pages.json`. Omit the last argument to measure only the current SDK. From the checkout containing this report, `node native/experiments/phase1/scale.mjs` validates the [recorded run](scale.json.gz) and prints this table.',
    ''
  ].join('\n')
}

if (process.argv[1]===fileURLToPath(import.meta.url)) process.stdout.write(scaleReport())
