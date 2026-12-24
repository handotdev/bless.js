// Secondary analysis. Leave both the measurement code and the original
// scoring rule alone. Look for dependence on order, time or a single round.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {root,digest,json} from '../../tests/support.mjs'
import {spread} from '../../bench/report.mjs'
import {rates} from '../bench/compare.mjs'
import {order} from '../../bench/options.mjs'
const dir=join(root,'standalone/evidence/bench')
const fmt=n=>n.toFixed(3)+'×'
const median=arr=>spread(arr).median
const unique=row=>row.job+' '+row.arm+' '+row.control+' '+row.workload+' '+row.clients

export function sensitivity(ten){
  assert.equal(ten.length,10)
  assert(ten.every((v,i)=>v.index===i&&typeof v.first==='boolean'&&Number.isFinite(v.ratio)&&v.ratio>0))
  const ratios=ten.map(r=>r.ratio)
  const split=flag=>ratios.filter((_,i)=>ten[i].first===flag)
  const a=split(true),b=split(false)
  assert(a.length && b.length)
  const before=median(a),after=median(b)
  const early=median(ratios.slice(0,5)),late=median(ratios.slice(5))
  const all=median(ratios)
  const omitted=ratios.map((_,i)=>median(ratios.filter((__,j)=>j!==i)))
  const spans=vs=>Math.min(...vs)<=1 && Math.max(...vs)>=1
  const flags=[]
  if(spans([before,after]))flags.push('order')
  if(spans([early,late]))flags.push('time')
  if(spans(omitted))flags.push('one round')
  return {all,before,after,runsBefore:a.length,runsAfter:b.length,early,late,omitted:spread(omitted),flags}
}

// Use actual block positions from run.json, including the interleaved
// shop. Check each position against the scheduled order independently.
export function analyze(job,run){
  const shop=job==='shop'
  assert(shop?run.passed:run.status==='checked')
  const arms=shop?run.arms:run.config.engines
  const alias=a=>a==='standalone'&&run.config?.workers===8?'pool8':a
  const blocks=rates(job,run)
  const list=arms.map(alias)
  const byStep=Array.from({length:10},(_,i)=>{
    const group=blocks.filter(v=>v.index===i)
    const seen=[...new Set(group.map(r=>r.arm))]
    assert.deepEqual(seen,order(list,i))
    assert(group.every(b=>b.errors===0&&b.timeouts===0&&b.disconnects===0))
    return group
  })
  const result=[]
  for(const arm of list.filter(k=>k==='standalone'||k==='pool8')){
    for(const control of list.filter(k=>['node','blood','next'].includes(k))){
      for(const {workload,clients} of byStep[0].filter(b=>b.arm===arm)){
        const inputs=byStep.map((group,index)=>{
          const one=key=>{
            const match=group.filter(b=>b.arm===key&&b.workload===workload&&b.clients===clients)
            assert.equal(match.length,1)
            return match[0]
          }
          const a=one(arm),b=one(control)
          assert.equal(a.count,b.count)
          return {index,first:group.indexOf(a)<group.indexOf(b),speed:a.rate/b.rate,
            cpu:a.cpu/b.cpu,p95:a.full.p95/b.full.p95,p99:a.full.p99/b.full.p99,rss:a.rss/b.rss}
        })
        const fields=['speed','cpu','p95','p99','rss']
        const stats=Object.fromEntries(fields.map(k=>[k,sensitivity(inputs.map(({index,first,...rest})=>({index,first,ratio:rest[k]})))]))
        result.push({job,arm,control,workload,clients,...stats,inputs})
      }
    }
  }
  return result
}

// Misses issue new keys. Later blocks on this process may retain memory
// allocated earlier. Keep the recorded order and both endpoint readings.
export function memoryOrder(job,run){
  assert.equal(run.status,'checked')
  return run.config.engines.map(engine=>{
    const traces=Array.from({length:run.config.rounds},(_,index)=>{
      const blocks=run.http.filter(b=>b.engine===engine&&b.index===index)
      const pick=workload=>{
        const rows=blocks.filter(b=>b.concurrency===32&&b.workload===workload)
        assert.equal(rows.length,1)
        const row=rows[0],before=row.before.rssMiB,after=row.after.rssMiB
        assert(before>0&&after>0&&row.cost.stable)
        assert.equal(row.cost.rssMiB,Math.max(before,after))
        return {position:blocks.indexOf(row),before,after}
      }
      const miss=pick('miss'),ssr=pick('ssr')
      return {index,miss,ssr,ssrFirst:ssr.position<miss.position}
    })
    const split=first=>spread(traces.filter(t=>t.ssrFirst===first).map(t=>Math.max(t.ssr.before,t.ssr.after)))
    return {job,arm:engine==='standalone'&&run.config.workers===8?'pool8':engine,
      before:spread(traces.map(t=>t.miss.before)),after:spread(traces.map(t=>t.miss.after)),
      delta:spread(traces.map(t=>t.miss.after-t.miss.before)),early:split(true),late:split(false),traces}
  })
}

// Same output bytes, different dispatch paths. Match measurements by round
// before subtraction. Keep negative estimates in the data.
export function probeCosts(blocks,rounds=10){
  const ordered=['pair-file','pair-api','pair-react']
  assert.equal(blocks.length,rounds*18)
  const result=[]
  for(const clients of [1,32])for(const arm of ['node','blood','standalone']){
    const group=blocks.filter(b=>b.clients===clients&&b.arm===arm)
    assert.equal(group.length,rounds*3)
    const inputs=Array.from({length:rounds},(_,index)=>{
      const sample=group.filter(b=>b.index===index)
      const [file,api,react]=ordered.map(workload=>{
        const matches=sample.filter(b=>b.workload===workload)
        assert.equal(matches.length,1)
        const [m]=matches
        assert(m.count===10000 && Number.isFinite(m.cpu) && m.cpu>0)
        assert.equal(m.errors+m.disconnects+m.timeouts,0)
        return m.cpu
      })
      return {index,file,api,react,apiMinusFile:api-file,reactMinusApi:react-api}
    })
    const analyze=field=>({...spread(inputs.map(r=>r[field])),positive:inputs.filter(r=>r[field]>0).length})
    result.push({arm,clients,inputs,dispatch:analyze('apiMinusFile'),render:analyze('reactMinusApi')})
  }
  return result
}

function table(headers,rows){
  const cells=a=>'| '+a.join(' | ')+' |'
  return [cells(headers),cells(headers.map(()=>'---')),...rows.map(cells)].join('\n')
}
function print(output){
  const contested=output.rows.filter(r=>r.speed.flags.length)
  const messages=['# How sensitive are the comparisons?',
    '[Full results](RESULTS.md) · [Method](README.md) · [Every paired value](../evidence/bench/sensitivity.json)',
    'The Mac was shared. Interleaving fresh processes reduces the influence of drift, but cannot recreate an idle machine. '+
    'These checks use all ten rounds of the two 100-page trials and the shop. The main scoring rules remain unchanged.',
    'Each figure is the median standalone throughput divided by its control after matching each round. Values above 1× favor standalone. '+
    'The order columns split rounds according to which engine ran first. Each time column covers five rounds. '+
    'The last range recomputes the median ten times, leaving out one pair at a time.',
    'A flag means the indicated split or range reaches both sides of 1× or touches 1×. '+
    'Treat a flagged lead or deficit as especially uncertain. A consistent direction in this sample cannot rule out host load or client limitations. '+
    'These ranges are descriptive and provide no statistical confidence level.',
    table(['Run','Host busy %, median','Range, %','1-minute load, median','Near saturation / samples'],
      output.host.map(s=>[s.job,s.busy.median.toFixed(1),s.busy.min.toFixed(1)+'–'+s.busy.max.toFixed(1),s.load.median.toFixed(1),
        s.atLeast95+' / '+s.busy.n])),
    'Host samples use changes in whole-machine CPU counters between observations, normally 30 seconds apart. Each interval counts once. Near saturation means at least 95% busy. '+
    'The totals include the browser, load generator, server and other work. The CPU column below counts only the serving processes per completed request. Lower CPU ratios use less CPU.',
    contested.length+' of '+output.rows.length+' throughput comparisons had at least one flag. The [raw breakdown](../evidence/bench/sensitivity.json) applies these checks separately to CPU per request, process RSS and both completion tails.']
  const names={ssr:'Fresh SSR',json:'JSON',hit:'Cached data',miss:'Cache miss',static:'Small SVG',wave:'Large SVG',shop:'Mixed shop'}
  for(const control of ['node','blood','next']){
    const rows=output.rows.filter(r=>r.control===control)
    messages.push('## Against '+({node:'direct Node',blood:'Blood with Node',next:'Next.js'}[control]),
      table(['Trial','Workload','Clients','VMs','All','CPU','First (n)','Second (n)','Early','Late','Leave one out','Flags'],
        rows.map(({job,arm,workload,clients,speed:r,cpu})=>[job,names[workload],clients,arm==='pool8'?8:1,
          fmt(r.all),fmt(cpu.all),fmt(r.before)+' ('+r.runsBefore+')',fmt(r.after)+' ('+r.runsAfter+')',fmt(r.early),fmt(r.late),
          fmt(r.omitted.min)+'–'+fmt(r.omitted.max),r.flags.join(', ')||'—'])))
  }
  const memory=v=>v?v.median.toFixed(1)+' ('+v.n+')':'—'
  messages.push('## Does request history affect memory?',
    'A server starts once per arm per round. The 32-client cache-miss block requests a new cache key every time. '+
    'The first three numeric columns show median process-tree RSS before and after that block and the median within-block change, in MiB. '+
    'The last two split fresh 32-client SSR measurements by whether they occurred earlier or later in the same process. Each cell includes its sample count.',
    table(['Trial','Runtime','Before misses','After misses','Change','SSR earlier','SSR later'],
      output.memory.map(r=>[r.job,r.arm,...[r.before,r.after,r.delta,r.early,r.late].map(memory)])),
    'The main score uses the larger of the two endpoint RSS readings. It can include retained memory from previous routes. '+
    'This extra check was added after seeing the first three rounds with Next.js. It cannot distinguish live cache entries from allocation, garbage collection, loaded code or other process state. Other blocks can intervene. These observations alone do not demonstrate a leak.')
  const delta=v=>v.median.toFixed(2)+' ('+v.positive+'/'+v.n+')'
  messages.push('## Cost of a small response',
    'All three paths return the same 15 HTML bytes. These are paired differences in total server CPU per response, in microseconds. '+
    'Each cell shows the median difference and the number of rounds where the extra work cost more. The estimates include differences in routing and headers. '+
    'A negative number can arise from noise or process effects and cannot establish negative rendering cost.',
    table(['Clients','Runtime','Constant API minus file','React API minus constant API'],
      output.probes.map(p=>[p.clients,p.arm,delta(p.dispatch),delta(p.render)])))
  return messages.join('\n\n')+'\n'
}

export function compute(){
  const report=join(dir,'results.json'),scores=json(report)
  assert(scores.passed)
  const output={report:digest(report),script:digest(import.meta.filename),host:[],rows:[],memory:[]}
  const probeFile=join(dir,scores.suites.probes.label,'run.json')
  assert.equal(digest(probeFile),scores.suites.probes.run)
  output.probes=probeCosts(rates('probes',json(probeFile)))
  for(const job of ['primary','tuned','control']){
    const suite=scores.suites[job],file=join(dir,suite.label,'run.json')
    assert.equal(digest(file),suite.run)
    output.memory.push(...memoryOrder(job,json(file)))
  }
  for(const job of ['primary','tuned','shop']){
    const suite=scores.suites[job]
    const file=join(dir,suite.label,'run.json'),host=join(dir,suite.label,'host.json')
    assert.equal(digest(file),suite.run)
    assert.equal(digest(host),suite.host)
    const readings=json(host).readings
    const busy=[]
    for(const [index,after] of readings.entries()){
      if(!index)continue
      const before=readings[index-1].cpuTotals,t=after.cpuTotals
      const total=Object.keys(t).reduce((sum,k)=>sum+t[k]-before[k],0)
      if(total>0)busy.push(100*(1-(t.idle-before.idle)/total))
    }
    assert.deepEqual(spread(busy),suite.busyPercent)
    output.host.push({job,load:suite.load,busy:suite.busyPercent,atLeast95:busy.filter(n=>n>=95).length})
    const measured=analyze(job,json(file))
    const expected=scores.ratios.filter(r=>r.job===job&&['standalone','pool8'].includes(r.arm))
    assert.equal(expected.length,measured.length)
    assert.equal(new Set(measured.map(unique)).size,expected.length)
    for(const item of measured){
      const ref=expected.find(v=>unique(v)===unique(item))
      assert(ref)
      for(const field of ['speed','cpu','p95','p99','rss'])assert.equal(item[field].all,ref[field].median)
      output.rows.push(item)
    }
  }
  return output
}
if(process.argv[1]&&resolve(process.argv[1])===import.meta.filename){
  assert(process.argv.length===2||process.argv.length===3&&process.argv[2]==='--check')
  const output=compute()
  for(const [path,content] of [[join(dir,'sensitivity.json'),JSON.stringify(output,null,2)+'\n'],
    [join(root,'standalone/bench/SENSITIVITY.md'),print(output)]]){
    if(process.argv[2]==='--check')assert.equal(readFileSync(path,'utf8'),content)
    else writeFileSync(path,content)
  }
  console.log('Checked ordering and time splits for',output.rows.length,'paired comparisons')
}
