// Explain every byte of the distribution. Static library sizes before
// linking do not measure the contribution of that library after linking.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFileSync,statSync,readFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import {root,artifacts,evidence,targets,json,file,save,print,text,digest,version} from './shared.mjs'

const product=join(artifacts,'packages')
const sdk=json(join(product,'manifest.json'))
const appDir=join(evidence,'releases/candidate-02')
const app=json(join(appDir,'release.json'))
const captures=join(evidence,'engine-inputs.json')
const output=join(import.meta.dirname,'SIZES.md')
const host=(t,run='release-01')=>json(join(evidence,'hosts',run,t+'.json'))
const inputs=['libv8.a','libtemporal.a']
const path=(t,n)=>join('.work/standalone/v8-evaluate',t==='darwin-arm64'?'':t,n)
const fmt=n=>n.toLocaleString('en-US')
const seconds=n=>(n/1000).toFixed(2)
const mib=b=>(b/1048576).toFixed(2)
const table=(headers,rows)=>[headers,headers.map(()=>'---'),...rows].map(row=>{
  assert.equal(row.length,headers.length)
  return '| '+row.join(' | ')+' |'
}).join('\n')
function measure(){
  const items={}
  for(const t of targets){
    items[t]=inputs.map(n=>{
      const archive=path(t,n),value=file(join(root,archive))
      assert.equal(host(t).source[archive],value.sha256)
      return value
    })
  }
  save(captures,print(items))
}
export function sizes(compress=false){
  assert.equal(app.version,version)
  assert.equal(app.passes,2)
  assert.equal(app.manifest,digest(join(product,'manifest.json')))
  assert(app.passed)
  for(const p of [sdk.generator,sdk.framework]){
    assert.equal(p.bytes,statSync(join(product,p.name)).size)
    assert.equal(p.sha256,digest(join(product,p.name)))
  }
  const capturesByTarget=json(captures)
  const code=targets.map(t=>{
    const start=host(t),again=host(t,'release-02')
    const values=capturesByTarget[t]
    assert.deepEqual(values.map(v=>v.name),inputs)
    for(const item of values){
      assert(item.bytes>0)
      for(const r of [start,again]){
        assert.equal(r.source[path(t,item.name)],item.sha256)
        assert.equal(r.info.sha256,sdk.hosts[t].sha256)
        assert.equal(r.bytes,start.bytes)
        if(t==='darwin-arm64')assert.deepEqual(r.build.linkInputs.find(f=>f.name===item.name),item)
        else assert(r.build.linkInputs.includes(item.sha256+'  '+item.name))
      }
    }
    return [t,...values.map(v=>fmt(v.bytes)),fmt(start.bytes),
      ...[start,again].map(r=>seconds(Date.parse(r.ended)-Date.parse(r.started)))]
  })
  const sections=targets.map(t=>{
    const rows=app.apps.map(name=>{
      const [a,b,...rest]=app.builds.filter(x=>x.name===name&&x.target===t)
      assert.deepEqual([a.pass,b.pass,rest.length],[1,2,0])
      const f=join(artifacts,t,name),m=json(join(appDir,t+'-'+name+'.json'))
      const bytes=statSync(f).size
      assert.equal(m.hostSha256,sdk.hosts[t].sha256)
      assert.equal(bytes,m.bytes)
      for(const entry of [a,b]){
        assert.equal(entry.sha256,m.sha256)
        assert.equal(entry.bytes,bytes)
        assert.equal(entry.gzip,a.gzip)
        assert.deepEqual(entry.sizes,m.sizes)
        assert.equal(entry.hostBytes,m.hostBytes)
        assert(entry.gzip>0&&entry.gzip<bytes)
        assert(entry.installMs>0&&entry.wallMs>0)
      }
      if(compress){
        assert.equal(digest(f),m.sha256)
        assert.equal(gzipSync(readFileSync(f)).length,a.gzip)
      }
      const {routes,server,licenses,assets,compressed}=m.sizes
      const sizes=[m.hostBytes,routes,server,assets,compressed,licenses]
      const remainder=bytes-sizes.reduce((x,y)=>x+y,0)
      assert(remainder>0)
      return ['['+name+'](../evidence/vessel/releases/candidate-02/'+t+'-'+name+'.json)',
        ...[...sizes,remainder,bytes,a.gzip].map(fmt)]
    })
    return '### '+t+'\n\n'+table(['App','Host','Routes','Server JS','Assets','Asset gzip','Notices','Other','File','File gzip'],rows)
  })
  const shop=app.builds.find(x=>x.target==='darwin-arm64'&&x.name==='record-shop')
  const times=app.apps.map(name=>{
    const rows=app.builds.filter(x=>x.name===name&&x.target==='darwin-arm64')
    return [name,...rows.map(x=>seconds(x.installMs)),...rows.map(x=>seconds(x.wallMs)),...rows.map(x=>seconds(x.cliMs))]
  })
  return `# What ships in Vessel

[Try the shop](../START-HERE.md) · [Verify the files](VERIFICATION.md) · [Recorded builds](../evidence/vessel/releases/candidate-02/release.json) · [SHA-256](../artifacts/vessel/SHA256SUMS)

The Mac record shop is **${mib(shop.bytes)} MiB** as a single executable, **${mib(shop.gzip)} MiB** as a gzip stream. The native host occupies ${(shop.hostBytes/shop.bytes*100).toFixed(1)}% of its file. Changing the app usually changes a small fraction of the download. The landing page is an exception because the site offers the complete starter archive as a downloadable asset.

## Development packages

The [SDK](../artifacts/vessel/packages/manifest.json) is ${fmt(sdk.framework.bytes)} bytes compressed. It carries native hosts and ordinary listeners for three targets. The ${fmt(sdk.generator.bytes)}-byte starter already includes the SDK. Both stay on the development machine. A deployment uses the chosen executable plus explicitly configured state such as a writable SQLite location.

## Native build inputs

The [V8 and Temporal archives](../evidence/vessel/engine-inputs.json) are static library **inputs in bytes**. The linker selects, merges and removes code. The prebuilt host column counts the resulting reusable file, including Blood, V8, native integrations and platform metadata. There is no separately loaded JS engine file. We cannot attribute an exact share of linked machine code to V8 alone from these measurements.

${table(['Target','V8 input','Temporal input','Prebuilt host','First build s','Repeat s'],code)}

The two native clocks cover [host compilation and linking](../evidence/vessel/hosts/release-01/) and [its repeat](../evidence/vessel/hosts/release-02/). Inputs, dependencies and toolchain layers were already prepared. An app build reuses these hosts.

## Every deployment file in bytes

Host ends at the payload offset. Signing replaces the Mac template signature. Assets include the public files, CSS and browser chunks stored in their original form. Asset gzip counts additional precompressed copies. Other includes metadata, framing, alignment and any final code signature. The first seven byte columns sum to the file length. File gzip measures compressing the entire runnable file for distribution. Unpack it before running. These are disk sizes, separate from browser traffic and resident memory.

${sections.join('\n\n')}

## Everyday builds in seconds

Two fresh Mac project trees, Node ${app.node} and npm ${app.npm}. Install includes the offline starter from the shipped generator. The wall clock includes the npm command, type checking, compilation, packaging and signing. CLI is the internal build timer inside that interval. Each first and second executable matched byte for byte. Use the [interleaved build study](../frameworks/results.html#build-production/clean/next) for repeat and edit comparisons.

${table(['App','Install 1','Install 2','Wall 1','Wall 2','CLI 1','CLI 2'],times)}

Run ${'`node standalone/vessel/sizes.mjs --check`'} to replay the inventories. ${'`--gzip`'} additionally reads, hashes and recompresses every released executable. The original measurements used Node ${app.node}. A different zlib build may emit different gzip lengths.
`
}
if(import.meta.filename===process.argv[1]){
  const mode=process.argv[2]
  assert([undefined,'--measure','--check','--gzip'].includes(mode))
  if(mode==='--measure')measure()
  const content=sizes(mode==='--gzip')
  if(!mode||mode==='--measure')writeFileSync(output,content)
  assert(text(output)===content,'Regenerate standalone/vessel/SIZES.md')
  console.log('Verified',app.builds.length/2,'deployment sizes',digest(output))
}
