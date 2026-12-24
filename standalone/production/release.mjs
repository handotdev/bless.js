// Keep one copy of the npm payload in Git. Verify both nested archives
// and every member against the recorded inventory, even on a clean clone.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {bundles,inspectPack,pack,report} from '../vessel/pack.mjs'
import {verifyHost} from '../vessel/native.mjs'
import {verifyListener} from '../vessel/listeners.mjs'
import {apps} from '../vessel/apps.mjs'
import {copy,current,digest,files,hash,json,label,make,print,replay,root,save,sdkVersion,targets} from '../vessel/shared.mjs'
import {inspect} from './inspect.mjs'

export const evidence=join(import.meta.dirname,'evidence')
export const releasePath=join(import.meta.dirname,'release.json')
const appNames=[...apps,'faults','library','portable'].sort()

function checkBuilds(record,manifest){
  assert.equal(record.version,sdkVersion)
  assert.equal(record.manifest,manifest)
  assert.deepEqual(Object.keys(record.apps).sort(),appNames)
  for(const [name,app] of Object.entries(record.apps)){
    assert.equal(hash(JSON.stringify(app.source.rows)),app.source.sha256,name)
    assert.deepEqual(Object.keys(app.outputs),targets)
    for(const t of targets){
      const row=app.outputs[t]
      assert.equal(row.name,name)
      assert.match(row.sha256,/^[a-f0-9]{64}$/)
      assert(Number.isSafeInteger(row.bytes)&&row.bytes>0)
    }
  }
}

function stage(tag,from=tag){
  const dir=bundles(label(from))
  const inv=inspectPack(from,dir)
  const abi=inspect(tag,from)
  const inputs=join(root,'.work/p0',label(tag),'apps.json')
  checkBuilds(json(inputs),abi.manifest)
  const receipt=report(from)
  const release={version:sdkVersion,tag,pack:from,receipt:digest(receipt),
    manifest:abi.manifest,builds:digest(inputs),abi:hash(print(abi))}
  make(current)
  for(const file of [inv.generator.name,'manifest.json','SHA256SUMS'])copy(join(dir,file),join(current,file))
  copy(inputs,join(evidence,'apps.json'))
  save(join(evidence,'abi.json'),print(abi))
  save(releasePath,print(release))
}

export function unpack(file,item,dir){
  assert.equal(digest(file),item.sha256,item.name)
  execFileSync('tar',['-xzf',file,'-C',dir])
  const pkg=join(dir,'package')
  assert.deepEqual(files(pkg),Object.keys(item.members).sort())
  for(const [path,expected] of Object.entries(item.members))assert.equal(digest(join(pkg,path)),expected,path)
  return pkg
}

export function verify(run){
  const release=json(releasePath)
  const record=report(label(release.pack))
  assert.equal(release.version,sdkVersion)
  assert.equal(digest(record),release.receipt)
  const pinned=json(record)
  assert(pinned.listeners)
  assert.equal(pinned.run,release.pack)
  assert.equal(pinned.version,sdkVersion)
  replay(pinned.source)
  const manifest=join(current,'manifest.json')
  assert.equal(digest(manifest),pinned.manifest)
  assert.equal(pinned.manifest,release.manifest)
  assert.equal(digest(join(current,'SHA256SUMS')),pinned.checksums)
  const inv=json(manifest)
  assert.deepEqual(inv.platforms,targets)
  assert.equal(inv.version,sdkVersion)
  assert.equal(inv.generator.name,'create-vessel-'+sdkVersion+'.tgz')
  assert.equal(inv.framework.name,'vesseljs-'+sdkVersion+'.tgz')
  const builds=join(evidence,'apps.json'),abi=join(evidence,'abi.json')
  assert.equal(digest(builds),release.builds)
  assert.equal(digest(abi),release.abi)
  const installed=json(builds)
  checkBuilds(installed,release.manifest)
  const inventory=json(abi)
  assert.equal(inventory.manifest,release.manifest)
  assert.equal(inventory.version,sdkVersion)
  const tmp=mkdtempSync(join(tmpdir(),'vessel-sdk-'))
  try{
    const tool=unpack(join(current,inv.generator.name),inv.generator,make(join(tmp,'installer')))
    const sdk=unpack(join(tool,'runtime/vesseljs.tgz'),inv.framework,make(join(tmp,'sdk')))
    for(const t of targets){
      const host=verifyHost(pinned.hosts,t,join(sdk,'bin/standalone',t))
      const listener=verifyListener(pinned.listeners,t,join(sdk,'bin/vessel-'+t))
      assert.deepEqual(host.info,inv.hosts[t])
      assert.equal(listener.output.sha256,inv.listeners[t])
      const measured=inventory.architectures[t]
      assert.equal(measured.host,host.info.sha256)
      assert.deepEqual(Object.keys(measured.apps).sort(),appNames)
      for(const name of appNames){
        const app=installed.apps[name]
        const {sha256,bytes}=app.outputs[t]
        assert.deepEqual(measured.apps[name],{sha256,bytes,inputs:app.source.sha256})
      }
    }
    if(run){
      const built=pack(label(run),pinned.hosts,targets,pinned.listeners,sdk)
      assert.deepEqual(built,inv)
      for(const f of ['manifest.json','SHA256SUMS',inv.generator.name])
        assert.equal(digest(join(bundles(run),f)),digest(join(current,f)),f)
      console.log('Byte-identical SDK, installer, manifest and checksums in',bundles(run))
    }
    console.log('Verified Vessel',sdkVersion,'with',appNames.length,'applications and',targets.length,'targets.')
  }finally{rmSync(tmp,{recursive:true,force:true})}
}
if(import.meta.filename===process.argv[1]){
  const [action='check',tag,from]=process.argv.slice(2)
  assert(['stage','check','repack'].includes(action))
  if(action==='stage')stage(tag,from)
  verify(action==='repack'?label(tag):undefined)
}
