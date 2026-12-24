// Pure HTTP oracle. Also runs as a test client outside either Linux image.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'

export async function checkHTTP(origin, engine) {
  const sample={title:'Milk Glass',artist:'Paper Canyon',side:'A'}
  const label={title:'雨 </script> & '+randomUUID().slice(0,6),artist:'Amélie 山',side:'B'}
  const marker='A printed title cannot be blank.'
  const feedback='Enter a title, an artist and side A or B.'
  const request=async (path,code,init)=>{
    const r=await fetch(origin+path,{signal:AbortSignal.timeout(10000),...init})
    assert.equal(r.status,code,path)
    assert.equal(r.headers.get('x-bless-engine'),engine)
    const raw=await r.text()
    assert(!raw.includes(marker))
    return raw
  }
  const body=await request('/?'+new URLSearchParams(label),200)
  assert(!body.includes(label.title))
  assert(body.includes('&lt;/script&gt;')&&body.includes('&amp;'))
  const data=JSON.parse(body.match(/<script id="__bless" type="application\/json">(.+?)<\/script>/s)[1]).data
  assert.deepEqual(data,{label,error:''})
  const navigation=await request('/?title=bad&artist=a&side=F',200,{headers:{accept:'application/vnd.bless+json'}})
  assert.deepEqual(JSON.parse(navigation).data,{label:sample,error:feedback})
  const post=async(input,code)=>JSON.parse(await request('/api/label',code,{method:'POST',
    headers:{'content-type':'application/json'},body:typeof input==='string'?input:JSON.stringify(input)}))
  const padded={...label,title:'   '+label.title+' ',artist:'\t'+label.artist+'   '}
  assert.deepEqual(await post(padded,200),{ok:true,label})
  assert.deepEqual(await post('{',400),{ok:false,error:'Expected JSON.'})
  const bad=[null,[],{}, {...label,title:'   '},{...label,artist:4},{...label,title:'x'.repeat(33)},
    {...label,artist:'y'.repeat(29)},{...label,side:'b'},{...label,extra:'ignored?'}]
  for(const value of bad)assert.deepEqual(await post(value,422),{ok:false,error:feedback})
  const edge={title:'x'.repeat(32),artist:'y'.repeat(28),side:'A'}
  assert.deepEqual(await post(edge,200),{ok:true,label:edge})
  await Promise.all(Array.from({length:16},async(_,i)=>{
    const input={...label,artist:label.artist+' '+i}
    assert.deepEqual(await post(input,200),{ok:true,label:input})
  }))
  return {html:1,navigation:1,accepted:2,malformed:1,rejected:bad.length,concurrent:16}
}
