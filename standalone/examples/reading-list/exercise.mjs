import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'

export const titles=['The Left Hand of Darkness','The Summer Book','The Dispossessed']
const testTitle="Reader's <list> & 雨"
const body=value=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)})
const path='/api/books'
export async function list(s){
  const response=await s.get(path)
  assert.equal(response.status,200,await response.clone().text())
  return response.json()
}
export async function change(s,input){
  const r=await s.get(path,body(input))
  assert.equal(r.status,200,await r.clone().text())
  return r.json()
}
export async function actions(s,license){
  assert.deepEqual(await list(s),[])
  const file=await s.get('/drizzle-license.txt')
  assert.equal(file.status,200)
  assert.equal(createHash('sha256').update(new Uint8Array(await file.arrayBuffer())).digest('hex'),license)
  const invalid=[]
  for(const [init,status] of [
    [{method:'POST',body:'no'},415],[{...body({}),body:'{'},400],
    ...[{add:'   '},{add:'x'.repeat(101)},{id:1,finished:1},{remove:-1},{add:'book',another:1},null].map(x=>[body(x),422])
  ]){
    const r=await s.get(path,init)
    assert.equal(r.status,status)
    assert((await r.json()).error)
    invalid.push(r.status)
  }
  assert.deepEqual(await list(s),[])
  const title=testTitle+' '+randomUUID()
  const initial=await change(s,{add:'  '+title+' '})
  assert.equal(initial.length,1)
  const {id}=initial[0]
  assert(Number.isSafeInteger(id)&&id>0)
  assert.deepEqual(initial,[{id,title,finished:false}])
  const updated=await change(s,{id,finished:true})
  assert.deepEqual(updated,[{id,title,finished:true}])
  const doc=await s.get('/'),html=await doc.text()
  assert.equal(doc.status,200)
  assert(html.includes('&lt;list&gt; &amp; 雨')&&html.includes(title.slice(-36))&&!html.includes('<list>'))
  assert(html.includes('aria-pressed="true"')&&html.includes('<svg'))
  const copies=await Promise.all(Array.from({length:12},()=>list(s)))
  for(const a of copies)assert.deepEqual(a,updated)
  assert.deepEqual(await change(s,{remove:id}),[])
  for(const add of titles)await change(s,{add})
  const rows=await list(s)
  assert.deepEqual(rows.map(x=>x.title),titles)
  assert.equal(new Set(rows.map(x=>x.id)).size,titles.length)
  assert(rows.every(x=>x.finished===false))
  return {license,invalid,reads:copies.length,escaped:true,rows}
}
