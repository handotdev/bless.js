import {test} from 'node:test'
import assert from 'node:assert/strict'
import {decode} from './shop-paths.mjs'

const operations='catalog detail cover search detail-nav pick saved-nav api saved guest catalog-nav cover signed-detail pick saved-nav api saved guest search detail-nav'.split(' ')
const values='hit hit - bypass hit none fresh none fresh none hit - bypass none fresh none fresh none bypass hit'.split(' ')
const config={clients:2,warmup:6,samples:80}
function input(){
  return Array.from({length:80},(_,i)=>{
    const lane=i<40?0:1
    const j=(3+lane*7+(i%40))%20
    return [10*(i%40),operations[j],200,1,1.5,j===5?6:3,100+j,values[j]==='-'?null:values[j],true]
  })
}
test('measure serial actions within each visitor and retain shape independently of latency',()=>{
  const rows=input()
  const a=decode(rows,config)
  assert.equal(a.data.length,12)
  assert.equal(a.data.find(x=>x.kind==='pick').full.p95,6)
  assert.equal(a.data.find(x=>x.kind==='pick').count,8)
  rows[0][5]=4
  assert.equal(decode(rows,config).sequence,a.sequence)
  rows[0][6]++
  assert.notEqual(decode(rows,config).sequence,a.sequence)
})
test('reject out of order actions, cache, status and clocks, even with the right total',()=>{
  for(const [column,value] of [[1,'saved'],[2,500],[3,3],[4,0],[5,-1],[6,0],[7,'hit']]){
    const rows=input()
    rows[0][column]=value
    assert.throws(()=>decode(rows,config))
  }
  const rows=input()
  rows[1][0]=1
  assert.throws(()=>decode(rows,config))
  assert.throws(()=>decode(input().reverse(),config))
  assert.throws(()=>decode(input().slice(1),config))
})
