// Micro-optimization experiment. Give each variant a local framework tree
// under .work/standalone/variants/<name>, and use the same 100-page app.
import {mkdirSync,mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {root} from '../../bench/fixture.mjs'
import {sha} from '../../bench/system.mjs'
import {trial} from '../../bench/http.mjs'
import {launch} from '../tests/service.mjs'
import {prepare,machine} from './apps.mjs'
const [label,...variants]=process.argv.slice(2)
assert(label && variants.length>=2 && [label,...variants].every(s=>/^[a-z0-9-]+$/.test(s)))
const output=join(root,'standalone/evidence/bench',label)
mkdirSync(output)
const work=mkdtempSync(join(root,'.work/variants-'))
const cfg={pages:100,engines:['standalone'],workloads:['ssr','json']}
const record={started:new Date(),command:process.argv.slice(2),host:machine(cfg),blocks:[],apps:{}}
const servers={}
const seen=new Set()
const save=()=>writeFileSync(join(output,'run.json'),JSON.stringify(record,null,2)+'\n')
try {
  for (const name of variants) {
    const fw=join(root,'.work/standalone/variants',name)
    const dir=join(work,name)
    const fixture=prepare(dir,'standalone',cfg)
    execFileSync(process.execPath,[join(fw,'bin/bless.mjs'),'build','--standalone'],{cwd:dir})
    const report=JSON.parse(readFileSync(join(dir,'.bless/build/standalone.json')))
    const file=join(dir,report.output)
    const sources={}
    for(const path of ['src/document.mjs','src/standalone/renderer.mjs','src/standalone/web-http.mjs']) sources[path]=sha(join(fw,path))
    record.apps[name]={fixture,sha256:sha(file),sources}
    servers[name]=await launch(file,{cwd:dir,workers:1})
    console.log(name,sha(file).slice(0,12))
  }
  assert.equal(new Set(Object.values(record.apps).map(x=>x.fixture.app.sha256)).size,1)
  assert.equal(new Set(Object.values(record.apps).map(x=>x.sha256)).size,variants.length)
  const rounds=12
  for (let i=0;i<rounds;i++) {
    const order=variants.slice(i%variants.length).concat(variants.slice(0,i%variants.length))
    if (Math.floor(i/variants.length)%2) order.reverse()
    for (const workload of i%2 ? [...cfg.workloads].reverse() : cfg.workloads) for (const name of order) {
      const {samples,...result}=await trial({engine:'standalone',port:servers[name].port,workload,concurrency:1,
        count:1500,warmup:160,seen,timeout:10000})
      const raw=`${i}-${name}-${workload}.json.gz`
      writeFileSync(join(output,raw),gzipSync(JSON.stringify(samples)))
      record.blocks.push({round:i,name,raw,...result})
      assert.equal(result.failed,0,result.errors.join())
    }
    console.log('round',i+1,record.blocks.slice(-variants.length*2).map(b=>b.name+' '+b.workload+' '+Math.round(b.okPerSecond)).join(' '))
    save()
  }
  record.passed=true
} finally {
  for (const server of Object.values(servers)) await server.stop()
  record.ended=new Date()
  save()
  rmSync(work,{force:true,recursive:true})
}
