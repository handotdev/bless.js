// Replay HTTP traces used by the public charts. Run from the repository root.
import assert from 'node:assert/strict'
import {readFileSync, existsSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {createHash} from 'node:crypto'

const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const data = JSON.parse(readFileSync(process.env.BENCHMARK_JSON??'examples/docs/reports/evidence/published.json'))
const q = (xs, p) => xs[Math.ceil(p*xs.length)-1]
const sources = [...new Set(data.studies.map(s=>s.source))]
let timed=0, raw=0, missing=0
for (const source of sources) {
  assert.match(source,/^[a-z0-9-]+$/)
  const preview=source==='p0-store-overlap-01'
  if (process.argv.includes('--preview-only')&&!preview) continue
  const root=preview?'standalone/production/evidence/store/overlap':'standalone/evidence/bench/'+source
  const samples=preview ? (process.env.P0_TRACE_DIR || root) : process.env.BENCHMARK_TRACE_DIR ? process.env.BENCHMARK_TRACE_DIR+'/'+source : root
  const read = file => readFileSync(root+'/'+file)
  const run=JSON.parse(preview?gunzipSync(read('run.json.gz')):read('run.json'))
  let nr=0, lost=0, requests=0
  for(const study of data.studies.filter(s=>s.source===source)) {
    const ids=study.series.map(s=>s.id==='pages'&&study.key==='pages'?'next':s.id)
    const workload=({linux:'ssr','linux-json':'json','linux-static':'static',pages:'ssr'})[study.key]??study.key
    const blocks=(run.http??run.blocks).filter(b=>ids.includes(b.id)&&(b.workload??workload)===workload&&(b.concurrency??b.clients)===study.clients)
    assert.equal(blocks.length,study.rounds*ids.length)
    for (const b of blocks) {
      assert.match(b.file,/^samples[\/-][\w-]+\.json\.gz$/)
      if (!existsSync(samples+'/'+b.file)) {lost++; continue}
      const rawBytes=readFileSync(samples+'/'+b.file)
      assert.equal(hash(rawBytes),b.sha256??b.sha??b.sample,b.file)
      const rows=JSON.parse(gunzipSync(rawBytes))
      const ttfb=new Float64Array(rows.length), end=new Float64Array(rows.length)
      const seen=new Set()
      const stats=b.stats??b.traffic??b
      const shop=stats!==b
      assert.equal(rows.length,study.samples)
      let reused=0
      const kinds={}
      for(let i=0;i<rows.length;i++) {
        const row=rows[i]
        const start=row[shop?0:1], status=row[shop?2:5], hdr=row[shop?4:3]
        ttfb[i]=row[shop?3:2]
        end[i]=row[shop?5:4]
        if(!(start>=0 && status===200 && row[6]>0 && ttfb[i]>0 && ttfb[i]<=hdr && hdr<=end[i] && start+end[i]<=b.ms+.001))
          throw Error('Invalid response '+source+' '+b.file+' '+i)
        reused+=+row[shop?8:7]
        if (shop) kinds[row[1]]=(kinds[row[1]]||0)+1
        else {
          if(row[9]!==null||row[0]!==study.warmup+i) throw Error('Request failure or misordered ID '+b.file)
          if(['ssr','json'].includes(workload)){
            assert.ok(row[8]&&!seen.has(row[8]),'Repeated UUID within block')
            seen.add(row[8])
          } else assert.equal(row[8],null)
        }
      }
      if(shop)assert.deepEqual(kinds,stats.counts)
      assert.equal(reused,stats.reused)
      ttfb.sort()
      end.sort()
      const cmp=stats.complete??stats.completion
      assert.deepEqual([q(ttfb,.95),q(end,.5),q(end,.95),q(end,.99)],[stats.ttfb.p95,cmp.p50,cmp.p95,cmp.p99],b.file)
      nr++
      requests+=rows.length
    }
  }
  raw+=nr
  timed+=requests
  missing+=lost
  console.log(source,{verified:nr,requests,unavailable:lost})
}
console.log({raw,timed,missing})
if(missing&&(!process.argv.includes('--allow-missing')||process.argv.includes('--require-traces')))throw Error('Full replay requires the retained HTTP traces.')
