// Run against an independently installed app with its own build report.
import assert from 'node:assert/strict'
import { appendFileSync, existsSync, readFileSync, statSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { launch } from './service.mjs'
import { hash } from './stress.mjs'

export async function traceApp(dir,binary,report) {
  const file=join(dir,'.bless','standalone.jsonl')
  const marker='private-'+randomUUID()
  const db=join(dir,'private-'+randomUUID(),'shop.db')
  const env={LANG:'en_US.UTF-8',PATH:process.env.PATH,BLESS_SHOP_DB:db}
  const hello=report.name==='dynamic-hello'
  const path=hello?'/hello/Visitor':'/records/blue-hour'
  const explain=(json=true)=> {
    const value=execFileSync(process.execPath,['node_modules/blessjs/bin/bless.mjs','explain',path,...(json?['--json']:[])],
      {cwd:dir,env,encoding:'utf8'})
    assert(!value.includes(marker) && !value.includes(dir))
    return json?JSON.parse(value):value
  }
  assert(!existsSync(file))
  const initial=explain()
  assert.equal(initial.observed,null)
  assert.equal(initial.build.executable.sha256,hash(binary))
  assert(initial.build.executable.largest.length)
  assert.match(explain(false),/No request was sent/)
  assert(!existsSync(db),'Build-only explain ran the loader')
  assert(!existsSync(file))
  const s=await launch(binary,{workers:4,cwd:dir,env:{BLESS_TRACE_FILE:file,BLESS_SHOP_DB:db}})
  try {
    const fetchPath=(hello?'/hello/'+marker:path)+'?note='+marker
    const r=await s.get(fetchPath,{headers:{cookie:'session='+marker,authorization:'Bearer '+marker}})
    assert.equal(r.status,200)
    const body=await r.text()
    assert(body.includes(hello?marker:'Blue Hour'))
    const after=explain()
    assert.equal(after.observed.scope,'route pattern')
    assert.equal(after.observed.engine,'standalone')
    assert.equal(after.observed.kind,'html')
    for(const k of ['routing','ingress','handler','modules','load','render'])
      assert(Number.isFinite(after.observed.timings[k]) && after.observed.timings[k]>=0,k)
    const text=explain(false)
    assert.match(text,/LAST REQUEST FOR THIS ROUTE PATTERN/)
    assert.match(text,/Ingress includes queue time/)
    if(!hello)assert.equal(after.observed.reuse.decision,'bypass')
    await Promise.all(Array.from({length:32},async(_,n)=>{
      const r=await s.get(fetchPath+'&v='+n,{headers:{accept:'application/vnd.bless+json'}})
      assert.equal(r.status,200)
      assert((await r.json()).data)
    }))
    const next=explain()
    assert.equal(next.observed.kind,'data')
    assert.equal(next.observed.timings.render,null)
    const raw=readFileSync(file,'utf8')
    assert(!(statSync(file).mode&0o077))
    assert(!raw.includes(marker) && !raw.includes('Blue Hour') && !raw.includes('Visitor'))
    assert(!raw.includes(dir) && !raw.includes(path))
    const rows=raw.trim().split('\n').map(line=>JSON.parse(line))
    assert.equal(rows.length,33)
    for(const item of rows)assert.equal(item.payload,report.payload)
    appendFileSync(file,JSON.stringify({...rows.at(-1),payload:report.payload+1,status:404})+'\n{"unfinished":')
    assert.deepEqual(explain().observed,next.observed)
    return {application:report.name,sha256:report.sha256,rows:rows.length,html:after.observed,data:next.observed,
      noLoad:initial.observed===null,privateMode:true,syntheticValuesAbsent:true,unrelatedAndPartialIgnored:true}
  } finally { await s.stop() }
}
