import assert from 'node:assert/strict'
import {test} from 'node:test'
import {durations} from './decode.mjs'

const origin=2n**54n
const encode=(incoming,outgoing)=>{
  const b=Buffer.alloc((incoming.length+outgoing.length)*32)
  let p=0
  for(const [id,x,y,z] of incoming)for(const value of [id,x,origin+y,origin+z]){
    b.writeBigUInt64LE(value,p)
    p+=8
  }
  for(const [id,x,y,z] of outgoing)for(const value of [id,origin+x,origin+y,origin+z]){
    b.writeBigUInt64LE(value,p)
    p+=8
  }
  return b
}
const entry=[[2n,27n,1n,9n],[3n,5n,2n,11n],[3n,42n,150n,350n]]
const exit=[[3n,40n,50n,110n],[2n,56n,118n,130n],[3n,550n,600n,623n]]
test('associate responses by connection and occurrence with nanosecond resolution',()=>{
  const pairs=durations(encode(entry,exit),3)
  assert.deepEqual(pairs.map(p=>p.key),[3n,2n,3n])
  assert.deepEqual(pairs.map(p=>p.result.parse),[0.005,0.027,0.042])
  assert.deepEqual(pairs[2].result,{parse:0.042,incoming:0.2,worker:0.2,outgoing:0.05,
    write:0.023,crossings:0.25,submittedToWrite:0.473})
})
test('reject incomplete mismatched or unordered samples',()=>{
  const message=(idx,value)=>{const x=structuredClone(exit);x[0][idx]=value;return x}
  const bad=encode(entry,exit).subarray(0,128)
  assert.throws(()=>durations(bad,3))
  for(const x of [message(0,9n),message(1,8n),message(2,39n),message(3,151n),message(3,46n)]){
    assert.throws(()=>durations(encode(entry,x),3))
  }
})
