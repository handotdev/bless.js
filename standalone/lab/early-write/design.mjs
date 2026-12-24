import assert from 'node:assert/strict'
import {join} from 'node:path'
import {receipt} from '../../vessel/native.mjs'
import {here,digest,path,evidence,label,json} from '../../vessel/shared.mjs'
import {audit,local} from './build.mjs'

export function design(mode){
  assert(['test','study'].includes(mode))
  const small=mode==='test'
  return {mode,pages:100,arms:['vessel','early','node'],drivers:4,
    rounds:small?1:18,samples:small?4096:10000,warmup:small?256:1024,
    idleMs:small?200:900,coldRounds:0,lanes:[['ssr',1],['ssr',32],['json',1],['json',32],['static',1],['static',32]]}
}

export function inputs(tag,target,extra){
  const proof=join(evidence,'early-write',label(tag),target+'.json')
  const p=json(proof)
  assert(p.passed&&p.tag===tag&&p.target===target)
  const host=p.job,meta=audit(host,target)
  assert.equal(meta.info.sha256,p.origin.template)
  const {rounds}=p.results.flow.early
  assert.deepEqual(rounds.map(t=>t.workers),[1,8])
  for(const trial of rounds){
    assert.equal(trial.replies,8192)
    assert(trial.counts[2]>trial.replies*.9)
    assert.equal(trial.counts[7],0)
  }
  const list=[import.meta.filename,local('apply.mjs'),local('permit.c'),local('build.mjs'),
    local('check.mjs'),join(here,'executable.mjs'),proof,receipt(host,target),receipt('release-01',target),...extra]
  return {host,info:meta.info,source:Object.fromEntries(list.map(f=>[path(f),digest(f)]))}
}
