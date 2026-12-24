// Secondary view of the recorded mixed workload. It never calls the server.
// Rows were saved in client order. Within each client, operations are serial.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {root,digest,json} from '../../tests/support.mjs'
import {stats} from '../../bench/http.mjs'
import {spread} from '../../bench/report.mjs'
import {shopColumns,shopStats} from '../bench/shop-traffic.mjs'

const files=join(root,'standalone/evidence/bench')
const doc=join(root,'standalone/bench/SHOP.md')
const resultFile=join(files,'shop-paths.json')
const cycle=['catalog','detail','cover','search','detail-nav','pick','saved-nav','api','saved','guest',
  'catalog-nav','cover','signed-detail','pick','saved-nav','api','saved','guest','search','detail-nav']
const names={
  catalog:'Catalog HTML',detail:'Public detail HTML',cover:'Cover art',search:'Search HTML',
  'detail-nav':'Detail navigation',pick:'Save or remove a pick','saved-nav':'Saved navigation',
  api:'Read picks',saved:'Saved HTML',guest:'Guest picks','catalog-nav':'Catalog navigation','signed-detail':'Private detail HTML'
}
const runtimes={node:'Node',blood:'Blood + Node',standalone:'One worker',pool8:'Eight workers'}
const q=['p50','p95','p99']
const fingerprint=rows=>createHash('sha256').update(JSON.stringify(rows)).digest('hex')
const unique=[...new Set(cycle)]
const action=kind=>['catalog','detail','catalog-nav','detail-nav'].includes(kind)?'hit':
  ['signed-detail','search'].includes(kind)?'bypass':['saved','saved-nav'].includes(kind)?'fresh':kind==='cover'?null:'none'

export function decode(rows,{clients,samples,warmup}){
  const perClient=samples/clients
  assert(perClient%cycle.length===0 && warmup%clients===0)
  assert.equal(rows.length,samples)
  const groups=Object.fromEntries(unique.map(kind=>[kind,[]]))
  const sequence=[]
  for(let lane=0;lane<clients;lane++){
    let done=0
    for(let k=0;k<perClient;k++){
      const row=rows[lane*perClient+k]
      assert.equal(row.length,shopColumns.length)
      const [start,kind,status,first,headers,end,bytes,cache,reused]=row
      assert.equal(kind,cycle[(lane*7+warmup/clients+k)%cycle.length])
      assert.equal(status,200)
      assert(start>=0 && start+0.001>=done && first>=0 && first<=headers && headers<=end)
      assert(bytes>0 && Number.isSafeInteger(bytes))
      assert.equal(typeof reused,'boolean')
      assert.equal(cache,action(kind))
      groups[kind].push(row)
      sequence.push([kind,status,bytes,cache])
      done=start+end
    }
  }
  const data=unique.map(kind=>{
    const group=groups[kind]
    const count=perClient*clients*cycle.filter(x=>x===kind).length/cycle.length
    assert.equal(group.length,count)
    return {kind,count,bytes:group.reduce((n,r)=>n+r[6],0),cache:action(kind),
      ttfb:stats(group.map(x=>x[3])),full:stats(group.map(x=>x[5]))}
  })
  return {sequence:fingerprint(sequence),data}
}

export function replay(label='release-shop'){
  assert(['release-shop','repeat-shop'].includes(label))
  const trial=join(files,label)
  const runFile=join(trial,'run.json')
  const run=json(runFile)
  assert(run.passed)
  assert.deepEqual(run.columns,shopColumns)
  assert.deepEqual(run.arms,Object.keys(runtimes))
  assert.deepEqual(run.concurrency,[1,32])
  assert.equal(run.rounds,10)
  assert.equal(run.samples,10240)
  assert.equal(run.warmup,640)
  assert.equal(run.blocks.length,80)
  const route=join(root,'standalone/bench/shop-traffic.mjs')
  assert.equal(run.host.hashes['standalone/bench/shop-traffic.mjs'],digest(route))
  const group=join(root,'standalone/bench/shop.mjs')
  assert.equal(run.host.hashes['standalone/bench/shop.mjs'],digest(group))
  const result={source:digest(import.meta.filename),run:digest(runFile),executable:run.executable,
    framework:run.framework,requests:0,blocks:[],sequences:{},rows:[]}
  for(const block of run.blocks){
    const {index,arm,clients,file,sha256}=block
    const name='samples/'+(index+1)+'-'+arm+'-'+clients+'.json.gz'
    assert.equal(name,file)
    const path=join(trial,file)
    assert.equal(digest(path),sha256)
    const batch=JSON.parse(gunzipSync(readFileSync(path)))
    assert.deepEqual(shopStats(batch),block.stats)
    const {sequence,data}=decode(batch,{clients,samples:run.samples,warmup:run.warmup})
    result.sequences[clients]??=sequence
    assert.equal(result.sequences[clients],sequence,'Unexpected change in per-client response shape at '+name)
    result.blocks.push({index,arm,clients,file,sha256,data})
    result.requests+=batch.length
  }
  for(const clients of run.concurrency)for(const kind of unique){
    const series=arm=>{
      const blocks=result.blocks.filter(b=>b.clients===clients && b.arm===arm)
      assert.deepEqual(blocks.map(b=>b.index),Array.from({length:10},(_,i)=>i))
      return blocks.map(b=>b.data.find(r=>r.kind===kind))
    }
    const baseline=series('node')
    for(const arm of run.arms){
      const rows=series(arm)
      const {count,bytes,cache}=rows[0]
      assert(rows.every(row=>row.count===count && row.bytes===bytes && row.cache===cache))
      const lane=key=>Object.fromEntries(q.map(t=>[t,spread(rows.map(r=>r[key][t]))]))
      const paired=key=>Object.fromEntries(q.map(t=>[t,spread(rows.map((r,i)=>r[key][t]/baseline[i][key][t]))]))
      result.rows.push({clients,arm,kind,cache,count,bytes,weakP99:rows[0].full.weakP99,
        first:lane('ttfb'),full:lane('full'),relativeToNode:paired('full'),
        p95Wins:rows.filter((row,i)=>row.full.p95<baseline[i].full.p95).length})
    }
  }
  assert.equal(result.requests,819200)
  assert.equal(result.rows.reduce((n,r)=>n+r.count*r.full.p95.n,0),result.requests)
  return result
}

export function render(data){
  const lines=['# Waiting for an action in the record shop','',
    'The [mixed shop test](shop-traffic.mjs) combines public pages, private lists, client navigations, static artwork and writes to SQLite. A visitor sends one request at a time. These are request latencies under mixed traffic. A navigation row covers just the data request. Rendering, browser input and paint are outside the clock.','',
    'Each cell gives **p50 / p95 completion in milliseconds**. Lower is faster. The figures are medians of ten block percentiles. There are 512 or 1,024 observations per action per round. A block contains 10,240 requests after 640 discarded warm-up requests. No action was run in isolation. In particular, a slow operation can make the next visitor wait.','',
    'The comparison verified all 819,200 statuses, operation sequences, response sizes and cache decisions. It compared each visitor’s full sequence against every other arm and round at the same concurrency. The live test also checked record data, the saved list after each mutation, anonymous reads and private session boundaries. A matching byte count alone would not show that the records were correct.','']
  for(const clients of [1,32]){
    lines.push('## '+(clients===1?'One visitor':'32 concurrent visitors'),'',
      '| Action | Per round | '+Object.values(runtimes).join(' | ')+' |',
      '| --- | ---: | ---: | ---: | ---: | ---: |')
    for(const kind of unique){
      const entries=data.rows.filter(r=>r.clients===clients && r.kind===kind)
      const values=entries.map(({full})=>[full.p50,full.p95].map(s=>s.median.toFixed(2)).join(' / '))
      lines.push('| '+[names[kind],entries[0].count,...values].join(' | ')+' |')
    }
    lines.push('')
  }
  lines.push('Catalog and public detail requests hit the public data cache. Signed-in details and search bypass it. Saved pages always fetch fresh data. Public HTML still requires React rendering. The one-visitor sequence uses just one of the four records used in the concurrent test. Compare the columns within each table.','',
    'The [per-round statistics](../evidence/bench/shop-paths.json) include first byte, completion, paired ratios against direct Node, operation counts, bytes and sequence hashes. Interpret p99 cautiously for 512-request groups. Their upper 1% contains only about five samples. Whole-server CPU and memory are measured per mixed block, with no per-action attribution.','',
    'Recompute with `node standalone/tools/shop-paths.mjs --check`. [All mixed-traffic samples](../evidence/bench/release-shop/) · [Throughput](RESULTS.md) · [Host load and order effects](SENSITIVITY.md)','')
  return lines.join('\n')
}
if(import.meta.filename===process.argv[1]){
  const data=replay(),md=render(data)
  if(process.argv.includes('--check')){
    assert.deepEqual(json(resultFile),data)
    assert.equal(readFileSync(doc,'utf8'),md)
  }else{
    writeFileSync(resultFile,JSON.stringify(data,null,2)+'\n')
    writeFileSync(doc,md)
  }
  console.log('Verified',data.requests,'mixed requests and',data.rows.length,'action summaries')
}
