import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {parseApple,parseLinux} from '../vessel/abi.mjs'
import {bundles} from '../vessel/pack.mjs'
import {root,current,json,label,hash,digest,targets,sdkVersion} from '../vessel/shared.mjs'

export const standardApps=['record-shop','stress','starter','portable','faults','library']
export const buildTargets=targets.filter(t=>process.platform==='darwin'||t!=='darwin-arm64')

export function inspect(tag,from='current',selected=targets){
  const dir=join(root,'.work/p0',label(tag))
  const packageDir=from==='current'?current:bundles(from)
  const manifest=join(packageDir,'manifest.json')
  const pkg=json(manifest)
  const apps=json(join(dir,'apps.json'))
  assert.equal(apps.version,sdkVersion)
  assert.equal(apps.manifest,digest(manifest))
  assert.equal(pkg.version,sdkVersion)
  assert.deepEqual(pkg.platforms,targets)
  const report={version:sdkVersion,manifest:apps.manifest,architectures:{}}
  assert(selected.length>0 && new Set(selected).size===selected.length)
  for(const target of selected){
    assert(targets.includes(target))
    const host=pkg.hosts[target]
    const rows={}
    let abi
    for(const [name,info] of Object.entries(apps.apps)){
      assert.equal(hash(JSON.stringify(info.source.rows)),info.source.sha256,name+' input digest')
      const file=join(dir,target,label(name))
      const bytes=readFileSync(file)
      const sha256=hash(bytes)
      assert.deepEqual(info.outputs[target],{name,sha256,bytes:bytes.length})
      const actual=target==='darwin-arm64'?parseApple(bytes):parseLinux(bytes,target)
      assert.deepEqual(actual.linked,host.shared.map(s=>s.split(' (')[0]))
      assert(!actual.linked.some(s=>/node|quickjs|deno|bun\.dylib|javascriptcore/i.test(s)))
      if(abi)assert.deepEqual(actual,abi)
      abi=actual
      rows[name]={sha256,bytes:bytes.length,inputs:info.source.sha256}
    }
    assert(abi)
    report.architectures[target]={host:host.sha256,abi,apps:rows}
  }
  return report
}

// Compare against the release inventory, independently of the build's own
// receipt. An omitted app, a mixed SDK or a partial target set is a failure.
export function matchRelease(report,selected=buildTargets){
  const inventory=join(import.meta.dirname,'evidence/abi.json')
  const release=json(join(import.meta.dirname,'release.json'))
  assert.equal(digest(inventory),release.abi)
  const expected=json(inventory)
  assert.equal(report.version,release.version)
  assert.equal(report.manifest,release.manifest)
  assert.deepEqual(Object.keys(report.architectures),selected)
  const names=Object.keys(report.architectures[selected[0]].apps).sort()
  for(const name of standardApps)assert(names.includes(name),'Missing application '+name)
  for(const target of selected){
    const actual=report.architectures[target]
    const reference=expected.architectures[target]
    assert.equal(actual.host,reference.host,target)
    assert.deepEqual(actual.abi,reference.abi,target)
    assert.deepEqual(Object.keys(actual.apps).sort(),names)
    for(const name of names)assert.deepEqual(actual.apps[name],reference.apps[name],target+' '+name)
  }
  return {version:report.version,apps:names.length,platforms:selected,verified:names.length*selected.length}
}

if(import.meta.filename===process.argv[1]){
  const [first,second,...rest]=process.argv.slice(2)
  assert.equal(rest.length,0)
  if(first==='--verify')console.log(JSON.stringify(matchRelease(inspect(second,'current',buildTargets))))
  else console.log(JSON.stringify(inspect(first,second)))
}
