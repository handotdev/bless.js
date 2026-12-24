import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {parseApple,parseLinux} from '../vessel/abi.mjs'
import {bundles} from '../vessel/pack.mjs'
import {root,current,json,label,hash,digest,targets,sdkVersion} from '../vessel/shared.mjs'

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
if(import.meta.filename===process.argv[1])console.log(JSON.stringify(inspect(...process.argv.slice(2))))
