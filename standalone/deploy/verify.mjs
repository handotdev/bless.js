import assert from 'node:assert/strict'
const [port,name]=process.argv.slice(1)
const url='http://127.0.0.1:'+port+'/hello/'+name+'?note=served%20locally'
const ids=[]
for(let i=0;i<2;i++) {
  const r=await fetch(url,{signal:AbortSignal.timeout(5000)})
  assert.equal(r.status,200)
  const body=await r.text()
  assert(body.includes(name) && body.includes('served locally'))
  const json=JSON.parse(body.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1])
  assert.equal(json.data.name,name)
  assert.equal(json.data.note,'served locally')
  assert.equal(typeof json.data.id,'string')
  ids.push(json.data.id)
}
console.log(JSON.stringify({count:ids.length,distinct:ids[0]!==ids[1]}))
