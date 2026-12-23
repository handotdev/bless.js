import test from 'node:test'
import assert from 'node:assert/strict'
import { measureFiles } from '../tools/measure-files.mjs'

const file=size=>({isFile:()=>true,size})

test('a trace rename retries the entire tree without losing or double-counting bytes',()=>{
  let committed=false
  const list=()=>['dev','dev/manifest.json',committed?'dev/requests.json':'dev/requests.json.77']
  const stat=name=>{
    if(name.endsWith('/dev')) return {isFile:()=>false}
    if(name.endsWith('.77')) {
      committed=true
      throw Object.assign(Error('renamed'),{code:'ENOENT'})
    }
    return name.endsWith('manifest.json')?file(committed?20:18):file(17)
  }
  assert.deepEqual(measureFiles('app',{list,stat}),{files:2,bytes:37,retries:1})
})

test('a changed listing retries even if every stat succeeded',()=>{
  let first=true
  const list=()=>first?['a']:['a','b']
  const stat=()=>{ first=false; return file(11) }
  assert.deepEqual(measureFiles('app',{list,stat}),{files:2,bytes:22,retries:1})
})

test('an unstable tree, missing directory and access errors are never reported as an empty app',()=>{
  let calls=0
  assert.throws(()=>measureFiles('app',{list:()=>[String(calls++)],stat:()=>file(8)}),/five consecutive/)
  assert.equal(calls,10)
  for(const [code,expected] of [['ENOENT',5],['EACCES',1]]) {
    calls=0
    const list=()=>{ calls++; throw Object.assign(Error(code),{code}) }
    assert.throws(()=>measureFiles('app',{list}),{code})
    assert.equal(calls,expected)
  }
})
