// Recreate every table in DELIVERY.md from the saved observations.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const read = name => JSON.parse(readFileSync(join(import.meta.dirname,'results',name+'.json'),'utf8'))
const sorted = values => [...values].sort((a,b)=>a-b)
export function median(values) {
  assert(values.length && values.every(Number.isFinite))
  const ordered=sorted(values), mid=Math.floor(ordered.length/2)
  return ordered.length%2 ? ordered[mid] : (ordered[mid-1]+ordered[mid])/2
}
const p95 = values => sorted(values)[Math.ceil(.95*values.length)-1]
const format = (n,digits=0) => n.toLocaleString('en-US',{minimumFractionDigits:digits,maximumFractionDigits:digits})
function markdown(columns,rows) {
  return [columns,columns.map(()=> '---'),...rows].map(row=>'| '+row.join(' | ')+' |').join('\n')
}

function pair(label,rows,measure,digits=2,higher=false,spread=false) {
  const [a,b]=['previous','candidate'].map(name=>rows.filter(row=>row.arm===name).sort((x,y)=>x.i-y.i))
  assert(a.length && a.length===b.length)
  const ratios=a.map((row,i)=>{
    assert.equal(row.i,b[i].i)
    return measure(b[i])/measure(row)
  })
  function percent(ratio) {
    const change=(ratio-1)*100
    return Math.abs(change)<.005 ? '0.0%' : (change>0?'+':'')+format(change,Math.abs(change)<.1?2:1)+'%'
  }
  const values=[label,format(median(a.map(measure)),digits),format(median(b.map(measure)),digits),
    percent(median(ratios)),ratios.filter(x=>higher?x>1:x<1).length+'/'+ratios.length]
  if (spread) {
    const ordered=sorted(ratios)
    const rank=q=>percent(ordered[Math.ceil(q*ordered.length)-1])
    values.push(rank(.25)+' to '+rank(.75))
  }
  return values
}

function comparison(study,repeat,baseline,table) {
  const wire=table(['Page','Mode before','Mode after','Script bytes before','Script bytes after','HTML bytes before','HTML bytes after'],
    [['Native form',study.wire.form],['Form with counter',study.wire.control],['Interactive record',study.apps]]
      .map(([name,{previous:a,candidate:b}])=>[name,a.mode,b.mode,format(a.jsBytes),format(b.jsBytes),
        a.htmlBytes?format(a.htmlBytes):'n/a',b.htmlBytes?format(b.htmlBytes):'n/a']))
  const columns=['Measure',baseline,'Preview','Paired change','Lower in preview']
  const timing=table(columns,[
    pair('Clean build (ms)',study.build,r=>r.clean),
    pair('Unchanged build (ms)',study.build,r=>r.warm),
    pair('Edit to two frames (ms)',study.edit,r=>median(r.samples.map(s=>s.elapsed))),
    pair('First interaction, edit study (ms)',study.edit,r=>r.interactiveMs),
    pair('Dev server ready, repeat (ms)',repeat.startup,r=>r.readyMs),
    pair('First response verified, repeat (ms)',repeat.startup,r=>r.verifiedMs),
    pair('First interaction, repeat (ms)',repeat.startup,r=>r.interactiveMs)
  ])
  const http=[]
  for(const [label,report] of [['Initial',study],['Repeat',repeat]]) for (const n of [1,32]) {
    const rows=report.http.filter(r=>r.concurrency===n)
    const name=label+', '+n+(n===1?' client':' clients')
    http.push(pair(name+' (requests/s)',rows,r=>r.okPerSecond,0))
    for(const field of ['p50','p95','p99'])
      http.push(pair(name+' '+field+' (ms)',rows,r=>r.complete[field],3))
  }
  return {wire,timing,http:table(columns,http)}
}

// Count each matched pair once, despite the change in requests per block.
// The individual studies remain visible, including any opposing results.
function combined(label,first,second) {
  const rows=[]
  for(const clients of [1,32]) {
    const blocks=[first,second].flatMap((study,index)=>study.http.filter(row=>row.concurrency===clients)
      .map(row=>({...row,i:row.i+index*first.options.rounds})))
    for (const measure of ['requests/s','p95','p99']) {
      const throughput=measure==='requests/s'
      const [, ...values]=pair('',blocks,r=>throughput ? r.okPerSecond : r.complete[measure],throughput?0:3,throughput,true)
      rows.push([label,clients,measure,...values])
    }
  }
  return rows
}

export function tables(table=markdown) {
  const study=read('delivery-100'), repeat=read('delivery-repeat')
  const main=read('delivery-main'), mainRepeat=read('delivery-main-repeat')
  const writes=read('action-traffic'), platforms=read('delivery-platforms')
  const primary=comparison(main,mainRepeat,'Main',table)
  const prior=comparison(study,repeat,'Alpha 6',table)
  const followup=read('action-extended')
  const paired=read('action-eight').rounds.flatMap((round,i)=>round.map(({name,traffic})=>({
    ...traffic[0],i,arm:name==='api'?'previous':'candidate'
  })))
  const clicks=[], traffic=[], extended=[]
  const writeColumns=['Save flow','Clients','Confirmed/s','p50 (ms)','p95 (ms)','p99 (ms)','Body bytes/write']
  for(const [name,label] of [['api','JSON API'],['actions','Page action'],['redirect','Explicit redirect']]) {
    const arms=writes.rounds.map(round=>round.find(r=>r.name===name))
    for(const rtt of [0,80]) {
      const visits=arms.map(a=>a.clicks.find(r=>r.rtt===rtt))
      const steady=visits.flatMap(r=>r.steady.map(s=>s.ms))
      clicks.push([label,rtt,format(median(visits.map(r=>r.first.ms)),1),
        format(median(steady),1),format(p95(steady),1)])
    }
    for (const [source,output] of [[writes,traffic],[followup,extended]]) {
      const runs=source.rounds.map(round=>round.find(r=>r.name===name))
      for(const clients of [1,8,32]) {
        const block=runs.map(a=>a.traffic.find(r=>r.clients===clients))
        const value=(key,digits)=>format(median(block.map(row=>row[key])),digits)
        output.push([label,clients,value('perSecond',0),value('p50',3),value('p95',3),value('p99',3),
          format(median(block.map(row=>row.decoded/row.n)),1)])
      }
    }
  }
  return {
    ...primary,priorWire:prior.wire,priorTiming:prior.timing,priorHttp:prior.http,
    pooled:table(['Reference','Clients','Measure','Before','Preview','Paired change','Preview faster','Middle half of changes'],
      [...combined('Main',main,mainRepeat),...combined('Alpha 6',study,repeat)]),
    clicks:table(['Save flow','Added RTT (ms)','First median (ms)','Repeat median (ms)','Repeat p95 (ms)'],clicks),
    traffic:table(writeColumns,traffic),
    extended:table(writeColumns,extended),
    eight:table(['8 writers','JSON API','Page action','Paired change','Action faster','Middle half of changes'],[
      pair('Confirmed/s',paired,r=>r.perSecond,0,true,true),
      ...['p50','p95','p99'].map(k=>pair(k+' (ms)',paired,r=>r[k],3,false,true))
    ]),
    platforms:table(['Platform','Execution','Checks (requests)','Shelf JS','Tempo JS','Search JS'],platforms.servers.map(
      r=>[r.target,r.execution,r.requests,...['/','/tempo','/search'].map(key=>format(r.bytes[key]))]))
  }
}

export function recordTables(input=read('record-comparison'),table=markdown) {
  const labels=input.runtime
    ? {next:'Next.js',node:'Vessel Node',blood:'Vessel Blood + Node',standalone:'Vessel Blood + V8'}
    : {next:'Next.js',blood:'Vessel'}
  const wire=[],http=[]
  for(const variant of ['form','control']) for(const [engine,name] of Object.entries(labels)) {
    const visits=input.wire.filter(row=>row.engine===engine && row.variant===variant && row.javaScriptEnabled)
    const row=visits[0]
    const size=fn=>format(median(visits.map(fn)))
    wire.push([variant==='form'?'Form':'Counter',name,row.js.length,size(r=>r.jsBytes),
      size(r=>r.inline.reduce((n,item)=>n+item.bytes,0)),size(r=>r.htmlBytes),size(r=>r.encodedHTML)])
  }
  for(const clients of [1,16]) for(const [engine,name] of Object.entries(labels)) {
    const rows=input.http.filter(row=>row.engine===engine && row.clients===clients)
    const measure=(key,digits=3)=>format(median(rows.map(row=>row[key])),digits)
    http.push([clients,name,measure('perSecond',0),measure('p50'),measure('p95'),measure('p99')])
  }
  return {
    browser:table(['Page','Server','JS files','JS body bytes','Inline bytes','HTML bytes','HTML on wire'],wire),
    server:table(['Clients','Server','Pages/s','p50 (ms)','p95 (ms)','p99 (ms)'],http)
  }
}

if(process.argv[1]===fileURLToPath(import.meta.url))
  for(const [name,body] of Object.entries(process.argv.includes('--record')?recordTables():tables())) console.log('<!-- '+name+' -->\n'+body+'\n<!-- /'+name+' -->\n')
