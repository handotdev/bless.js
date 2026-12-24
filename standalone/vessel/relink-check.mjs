// Keep every byte of the existing stress app, including its notices. Useful
// only while comparing native hosts with exactly the same components and ABI.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {extract} from '../frameworks/io.mjs'
import {runtime,verifyHost} from './native.mjs'
import {assemble} from './executable.mjs'
import {location,proof} from './release.mjs'
import {evidence,label,json,make,save,print,digest,hash,stamp} from './shared.mjs'
const [tag,hosts,target,ref='preflight-01']=process.argv.slice(2)
const {info}=verifyHost(hosts,target)
const previous=json(join(proof(ref),target+'-stress.json'))
for(const key of ['shared','components','blood','js','sqlite','curl','mbedtls','version','target']){
  assert.deepEqual(previous[key],info[key],key)
}
const old=join(location(ref),target,'stress')
assert.equal(digest(old),previous.sha256)
const original=extract(old)
const path=join(make(join(location(tag),target)),'stress')
const newer=assemble(join(runtime(hosts,target),'vessel'),path,original,target==='darwin-arm64',info)
const result=extract(path)
assert(result.data.equals(original.data))
assert.equal(result.count,original.count)
save(join(evidence,'relink',label(tag)+'-'+target+'.json'),print({
  tag,hosts,target,ref,at:stamp(),driver:digest(import.meta.filename),host:info.sha256,
  before:previous.sha256,after:digest(path),payload:hash(result.data),passed:true
}))
console.log(tag,target,newer.sha256)
