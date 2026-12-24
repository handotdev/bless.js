// Executed in a separate test client, never copied into the server image.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const [port,app,key,expected]=process.argv.slice(1)
const get=async(path,headers={})=>{
  const r=await fetch('http://127.0.0.1:'+port+path,{headers,signal:AbortSignal.timeout(15000)})
  assert.equal(r.status,200,path)
  assert.equal(r.headers.get('x-bless-engine'),'standalone')
  return r
}
if(app==='dynamic-hello'){
  const path='/hello/'+key+'?note=localhost%20%CE%A9'
  const values=[]
  for(let i=0;i<3;i++){
    const html=i<2
    const r=await get(path,html?{}:{accept:'application/vnd.vessel+json'})
    let data
    if(html){
      assert.match(r.headers.get('content-type'),/^text\/html/)
      const body=await r.text()
      assert(body.includes(key)&&body.includes('localhost Ω')&&body.includes('</html>'))
      const content=body.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)
      assert(content)
      data=JSON.parse(content[1]).data
    }else{
      assert.match(r.headers.get('content-type'),/json/)
      data=(await r.json()).data
    }
    assert.equal(data.name,key)
    assert.equal(data.note,'localhost Ω')
    assert.equal(typeof data.id,'string')
    assert(data.id.length>10)
    values.push(data.id)
  }
  assert.equal(new Set(values).size,3)
  console.log(JSON.stringify({html:2,navigation:1,fresh:3}))
}else if(app==='starter'){
  const home=await (await get('/')).text()
  assert(home.includes('Vessel')&&home.includes('Add a star')&&home.includes('world.'))
  assert(home.includes('/vessel.svg')&&home.includes('app/page.tsx'))
  const logo=await get('/vessel.svg')
  assert.match(logo.headers.get('content-type'),/^image\/svg\+xml/)
  assert((await logo.text()).includes('<svg'))
  console.log(JSON.stringify({html:1,svg:1}))
}else{
  assert.equal(app,'landing')
  const home=await (await get('/')).text()
  assert(home.includes('built with Blood')&&home.includes(key))
  const docs=await (await get('/docs')).text()
  assert(docs.includes('Vessel'))
  const bytes=Buffer.from(await (await get('/'+key)).arrayBuffer())
  const starter=createHash('sha256').update(bytes).digest('hex')
  assert.equal(starter,expected)
  console.log(JSON.stringify({html:2,bytes:bytes.length,starter}))
}
