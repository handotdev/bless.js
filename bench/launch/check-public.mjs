import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const [home,data]=process.argv.slice(2)
const html=readFileSync(home,'utf8'),raw=readFileSync(data)
const published=JSON.parse(raw)
const match=html.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)
assert(match)
const {metrics,headline,frameworks}=JSON.parse(match[1]).data.benchmarks
assert.deepEqual(headline,published.headline)
assert.equal(metrics.length,published.metrics.length)
const combined=!frameworks['router-node']
if(combined)assert.equal(frameworks.router.version,published.frameworks['router-node'].version)
else assert.deepEqual(frameworks,published.frameworks)
let values=0
for(const [i,point] of metrics.entries()){
 const source=published.metrics[i]
 const node=source.values.find(v=>v.id==='router-node')
 const rows=combined&&node?source.values.filter(v=>v.id!=='router').map(v=>v.id==='router-node'?{id:'router',value:v.value}:v):source.values
 assert.deepEqual(point,{...source,values:rows})
 values+=rows.length
}
assert.equal((html.match(/data-series="/g)||[]).length,values)
console.log(JSON.stringify({sha256:createHash('sha256').update(raw).digest('hex'),values,combined,metrics:metrics.length,headline},null,2))
