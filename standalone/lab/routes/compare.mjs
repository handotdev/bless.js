// Read raw, one-client completion times by manifest position. Interleaved
// visits are useful here. Otherwise the first routes could all be colder.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {readFileSync,writeFileSync} from 'node:fs'
import {json,text,print,hash,digest} from '../../vessel/shared.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {spread} from '../../../bench/report.mjs'
import {local} from './transform.mjs'

const tags=['index-study-01','index-js-study-01']
const names={vessel:'Vessel',indexed:'Vessel + index',node:'Direct Node',blood:'Blood + Node'}
const number=(n,d=0)=>n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})
const pct=x=>(x>1?'+':'')+number(100*(x-1),1)+'%'
const table=(head,rows)=>[head,head.map(()=>'---'),...rows].map(row=>{
  assert.equal(row.length,head.length)
  return '| '+row.join(' | ')+' |'
}).join('\n')
const median=a=>spread(a)?.median
export function load(tag){
  const dir=evidence(tag),raw=join(dir,'run.json')
  const r=json(raw),s=json(join(dir,'summary.json'))
  assert.equal(s.tag,tag)
  assert(r.passed&&s.run===digest(raw))
  assert.equal(s.errors+s.timeouts+s.disconnects,0)
  assert.equal(s.requests,s.blocks*s.test.samples)
  assert.equal(s.test.sets,997)
  const paths=Array.from({length:997},(_,i)=>'/sets/[region]/r'+String(i+1).padStart(4,'0')+'/[slug]')
  assert.equal(hash(print(['/archive/[slug]','/records/[slug]',...paths])),r.order)
  const priority={}
  for(const id of r.test.arms){
    const data=r.http.filter(x=>x.id===id&&x.workload==='ssr'&&x.concurrency===1)
    assert.equal(data.length,r.test.rounds)
    const series=data.map(b=>{
      const payload=readFileSync(join(dir,b.file))
      assert.equal(hash(payload),b.sha256)
      const groups=[[[],[]],[[],[]],[[],[]]]
      const rows=JSON.parse(gunzipSync(payload))
      assert.equal(rows.length,r.test.samples)
      for(const [pos,x] of rows.entries()){
        assert.equal(x[0],r.test.warmup+pos)
        assert.equal(x[5],200)
        assert.equal(x[9],null)
        const set=1+(x[0]*97)%997
        const k=set<=100?0:set>=898?2:(set>=449&&set<=548?1:-1)
        if(k<0)continue
        groups[k][0].push(x[4]*1000)
        if(id==='node'||id==='blood'){
          const m=x[10].match(/(?:^|, )routing;dur=([\d.]+)/)
          assert(m)
          groups[k][1].push(1000*Number(m[1]))
        }
      }
      for(const g of groups)assert.equal(g[0].length,r.test.samples/997*100)
      return groups.map(g=>g.map(median))
    })
    priority[id]=Array.from({length:3},(_,i)=>[0,1].map(k=>median(series.map(a=>a[i][k]))))
  }
  return {...s,priority}
}
export function section(s){
  const modified=s.modified
  const label=id=>modified&&id==='node'?'Direct Node + JS index':names[id]
  const details=table(['Server','HTML/s · 1','p95 ms · 1','CPU µs · 1','HTML/s · 32','p95 ms · 32','CPU µs · 32','RSS MiB · 32','JSON/s · 32','Ready ms'],
    ['vessel','indexed','node','blood'].map(id=>{
      const select=(w,n)=>s.rows.find(b=>b.arm===id&&b.workload===w&&b.clients===n)
      const blocks=[select('ssr',1),select('ssr',32)]
      return [label(id),...blocks.flatMap(b=>[number(b.rate.median),number(b.full.p95.median,3),number(b.cpu.median,1)]),
        number(blocks[1].rss.median,1),number(select('json',32).rate.median),number(s.launches.find(x=>x.id===id).ready.median,2)]
    }))
  const calls=table(['One client','Early µs','Middle µs','Late µs','Early route µs','Middle route µs','Late route µs'],
    Object.entries(s.priority).map(([id,d])=>[label(id),...[0,1].flatMap(k=>d.map(ms=>ms[k]===undefined?'—':number(ms[k],1)))]))
  const sensitivity=table(['Index vs release','Rate change','Wins','Before','After','p95 change','Lower p95','CPU change','Less CPU'],
    s.matches.filter(x=>x.control==='vessel').map(m=>[(m.workload==='ssr'?'HTML':'JSON')+' · '+m.clients,
      pct(m.speed.median),m.wins+'/'+m.rounds,...[m.before,m.after].map(v=>v?pct(v.median):'—'),
      pct(m.p95.median),m.fasterTail+'/'+m.rounds,pct(m.cpu.median),m.cheaper+'/'+m.rounds]))
  return [
    modified?'## A faster JavaScript control':'## Packaged servers and the Blood experiment',
    '[Summary](../../evidence/bench/'+s.tag+'/summary.json) · [Raw blocks](../../evidence/bench/'+s.tag+'/run.json) · '+number(s.requests)+
      ' timed requests, '+s.coldLoads+' cold browser visits, '+number(s.busy.median,1)+'% median host CPU and zero timed failures.',
    modified?'This run replaces the [direct Node route lookup](../../../packages/blessjs/src/match.mjs) with an [experimental JS index](compiled.mjs) after building in a new temporary project. The app and both standalone executables are byte-identical to the first study. The Blood adapter already receives a selected route ID. It still validates the chosen rule.':
      'The release and index hosts use identical application bytes. Both run one V8 worker. The Node controls use the original package.',
    details,
    'Below, a positive rate change favors the Blood index. A negative p95 or CPU change favors it. Before and after split the throughput changes according to which host ran first in a round. CPU is server time per response.',
    sensitivity,
    'These completion times group requests by where their rule appears in the table. The last three columns use the routing field in the response, when present.',
    calls
  ].join('\n\n')
}
function summary(){
  const [original,js]=tags.map(load)
  assert.equal(js.baseline,original.tag)
  for(const f of ['release','indexed','archive','payload','host'])assert.equal(original[f],js[f])
  assert.equal(js.test.mode,'study')
  assert.deepEqual(original.test,js.test)
  assert(original.ended<js.started)
  const t=js.test
  const attempts=number(original.requests+js.requests)
  const lead=js.controls.vessel.find(x=>x.control==='node'&&x.workload==='ssr'&&x.clients===32)
  return [
    '# Searching 999 dynamic routes',
    '[Design](README.md) · [Correctness checks](../../evidence/vessel/routes/index-proof-02.json) · [Separate release benchmark](../../frameworks/SCORECARD.md)',
    'In the run with the indexed JavaScript control, the shipping Vessel server handled **'+number(lead.speed.median,2)+
      '×** the direct Node throughput at 32 clients. It used '+number(100*lead.cpu.median,1)+'% of the CPU time per response. These are paired medians. Both studies together checked '+attempts+' requests. No response failed.',
    'Each study rotates four programs for '+t.rounds+' rounds on one Apple silicon Mac. The app includes 997 set pages, each with a region and a slug. The client requests every set 12 times per measured HTML block, validating both parameters, the specific page, a fresh ID and all tracks. One client uses one driving thread. For 32 clients, four threads use eight connections each. The API path uses a literal route. Columns labeled 1 and 32 give the client count.',
    'Early, middle and late groups use sets 1–100, 449–548 and 898–997 in the [verified manifest order](compare.mjs). They occur throughout every block. Times are medians of block medians. The standalone responses omit a distinct routing field. Total completion also includes the client, server execution and loopback. An empty routing cell means no separate measurement.',
    section(original),section(js),
    '## Reproduction',
    'Release executable '+js.release+'. Experimental executable '+js.indexed+'. Shared payload '+js.payload+'. These experiments leave the packaged SDK and release scorecard intact.',
    'Each study must be compared within its own rounds. See [how to reproduce](README.md). The [table generator](compare.mjs) checks both run hashes, the manifest order and the raw position samples.'
  ].join('\n\n')+'\n'
}
if(process.argv[1]===import.meta.filename){
  const file=local('RESULTS.md'),content=summary()
  const mode=process.argv[2]
  assert(!mode||mode==='--check')
  if(!mode)writeFileSync(file,content)
  assert.equal(content,text(file))
  console.log('Verified dynamic route report',digest(file))
}
