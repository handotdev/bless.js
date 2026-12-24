// Explain the original Linux-vs-Mac byte mismatch without rebuilding or
// editing any binary. Derive both historical hashes from the delivered bytes.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {crc32,gunzipSync} from 'node:zlib'
import {root,json,digest} from '../../tests/support.mjs'

const base=join(root,'standalone'),read=file=>json(join(base,'evidence',file+'.json'))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
export function auditPortability(){
  const old=read('before-portable/release-final/release'),prior=read('builder-01')
  const current=read('release-final/release'),linux=read('builder-02')
  assert(old.passed && !prior.passed && current.passed && linux.passed)
  assert.match(prior.error,/Linux and Mac output differ/)
  for(const [proof,release] of [[prior,old],[linux,current]]){
    assert.equal(proof.source,digest(join(base,'container/builder.mjs')))
    assert.equal(proof.network,'none')
    assert.equal(proof.result.compilerInPath,false)
    assert.equal(proof.result.arch,'arm64')
    assert.equal(proof.result.uid,65532)
    assert.equal(proof.result.node,release.node)
    assert.equal(proof.result.npm,release.npm)
    assert.equal(proof.result.generator,release.generator)
    assert.equal(proof.result.builds.length,4)
    assert.deepEqual(proof.result.builds.map(r=>r.target+'/'+r.name),['linux-arm64/starter','linux-x64/starter',
      'linux-arm64/record-shop','linux-x64/record-shop'])
    assert.deepEqual(proof.blobs,linux.blobs)
    for(const r of proof.result.builds) {
      assert.equal(r.framework,release.framework)
      assert.equal(!!r.ranInspector,r.target==='linux-arm64')
    }
  }
  const report={payloads:0,correctedHeaders:0,matchedEarlierLinuxArtifacts:0,explainedDifferences:0,identicalBuilderOutputs:0}
  for(const row of current.builds.filter(b=>b.pass===1)){
    const {target,name}=row
    const match=b=>b.target===target&&b.name===name
    const before=old.builds.find(match)
    assert.equal(row.host,before.host)
    assert.equal(before.payloadChecks.serverSha256,row.payloadChecks.serverSha256)
    assert.equal(before.payloadChecks.noticesSha256,row.payloadChecks.noticesSha256)
    const binary=readFileSync(join(base,'artifacts/final',target,name))
    assert.equal(sha(binary),row.sha256)
    const marker=binary.indexOf('BLESS-SINGLE-EXECUTABLE!')
    assert(marker>0)
    const start=Number(binary.readBigUInt64LE(marker+32)),size=Number(binary.readBigUInt64LE(marker+40))
    const payload=binary.subarray(start,start+size)
    assert.equal(sha(payload),row.payloadChecks.contentSha256)
    assert.equal(crc32(payload),binary.readUInt32LE(marker+48))
    const entries=[]
    for(let p=0;p<payload.length;){
      const end=p+4+payload.readUInt32LE(p)
      assert(end<payload.length&&payload[end]===0)
      entries.push(payload.subarray(p+4,end))
      p=end+1
    }
    const files=entries[0].toString().trimEnd().split('\n').map(s=>s.split('\t')).filter(fields=>fields.length===7)
    assert.equal(files.length,row.payloadChecks.compressed)
    for(const [,,,raw,,,gzip] of files){
      assert.equal(entries[gzip].readUInt32LE(0),0x00088b1f)
      assert.equal(entries[gzip][9],255)
      assert(gunzipSync(entries[gzip]).equals(entries[raw]))
    }
    report.payloads++
    report.correctedHeaders+=files.length
    // Reconstruct only in memory. The Mach-O signature covers the payload,
    // so compare just its payload digest. Linux also permits a whole-file test.
    const restored=os=>{
      for(const fields of files)entries[fields[6]][9]=os
      binary.writeUInt32LE(crc32(payload),marker+48)
      return sha(binary)
    }
    const macBuilt=restored(19)
    assert.equal(sha(payload),before.payloadChecks.contentSha256)
    if(target==='darwin-arm64')continue
    assert.equal(macBuilt,before.sha256)
    report.matchedEarlierLinuxArtifacts++
    const native=prior.result.builds.find(match)
    if(!native)continue
    assert.notEqual(native.sha256,macBuilt)
    assert.equal(restored(3),native.sha256)
    report.explainedDifferences++
    assert.equal(linux.result.builds.find(match).sha256,row.sha256)
    report.identicalBuilderOutputs++
  }
  assert.deepEqual(report,{payloads:21,correctedHeaders:204,matchedEarlierLinuxArtifacts:14,explainedDifferences:4,identicalBuilderOutputs:4})
  return report
}
if(process.argv[1]===fileURLToPath(import.meta.url))console.log(auditPortability())
