// Single-worker attribution, run apart from the uninstrumented throughput trials.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {root} from '../../bench/fixture.mjs'
import {sha} from '../../bench/system.mjs'
import {prepare,machine} from './apps.mjs'
import {prepareRelease} from './refresh-input.mjs'
import {launch} from '../tests/service.mjs'
const label=process.argv[2]
assert(/^[\w-]+$/.test(label) && label,'Pass a fresh result label')
const scratch=mkdtempSync(join(root,'.work/profile-'))
const {work:cwd,installed,cli}=prepareRelease(scratch)
const out=join(root,'standalone/evidence/bench',label)
mkdirSync(out)
const config={engines:['standalone'],workloads:['ssr','json'],pages:100}
const source=prepare(join(cwd,'standalone'),'standalone',config)
const dir=join(cwd,'standalone'), trace=join(cwd,'timings.jsonl')
const meta={start:new Date(),profile:label,source,installed,host:machine(config)}
const stats=values=>{
  const a=values.filter(x=>x>=0).sort((a,b)=>a-b)
  return {n:a.length,p50:a[Math.floor(.5*a.length)],p95:a[Math.floor(.95*a.length)]}
}
try {
  execFileSync(process.execPath,[cli,'build','--standalone'],{cwd:dir})
  const report=JSON.parse(readFileSync(join(dir,'.bless/build/standalone.json')))
  const binary=join(dir,report.output)
  assert.equal(report.sha256,sha(binary))
  meta.binary=report.sha256
  const server=await launch(binary,{cwd,workers:1,env:{BLESS_TRACE_FILE:trace}})
  const ids=new Set()
  const n=1200
  try {
    for(const kind of ['html','data','api']) {
      for(let i=0;i<n;i++) {
        const path=kind==='api'?'/api/pulse':'/records/blue-hour'
        const headers=kind==='data'?{accept:'application/vnd.bless+json'}:{}
        const r=await server.get(path,{headers})
        const body=await r.text()
        assert.equal(r.status,200)
        if(kind==='html')assert(body.includes('Listening room'))
        const id=body.match(/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[a-f0-9]{4}-[a-f0-9]{12}/)?.[0]
        if(kind!=='api'){assert(id && !ids.has(id));ids.add(id)}
      }
    }
  } finally {await server.stop()}
  const raw=readFileSync(trace)
  writeFileSync(join(out,'timings.jsonl.gz'),gzipSync(raw))
  const rows=raw.toString().trim().split('\n').map(line=>JSON.parse(line))
  meta.timingFile=sha(join(out,'timings.jsonl.gz'))
  for(const kind of ['html','data','api']){
    const a=rows.filter(r=>r.kind===kind && r.status===200 && r.payload===report.payload)
    assert.equal(a.length,n)
    a.splice(0,200)
    const times={}
    for(const stage of ['routing','ingress','handler','modules','load','render'])
      times[stage]=stats(a.map(row=>row[stage]))
    times.remainder=stats(a.map(row=>row.handler-Math.max(row.load,0)-Math.max(row.modules,0)-Math.max(row.render,0)))
    meta[kind]=times
    console.log(kind,Object.fromEntries(Object.entries(times).map(([stage,t])=>[stage,t.p50])))
  }
  meta.passed=true
} finally {
  meta.finished=new Date()
  writeFileSync(join(out,'profile.json'),JSON.stringify(meta,null,2)+'\n')
  rmSync(scratch,{recursive:true,force:true})
}
