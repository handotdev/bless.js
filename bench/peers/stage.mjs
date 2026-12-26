// Reuse the frozen launch apps. No npm credentials, live registry, or edits
// to those apps are required. Only the disposable Vessel installs change.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {chmodSync,constants,copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {basename,dirname,join,resolve} from 'node:path'

const root=resolve(import.meta.dirname,'../..')
const [output,original,reference,lab,archives]=process.argv.slice(2)
assert(output && original && reference,'Use stage.mjs new-output launch-input alpha18.tgz [framework-lab] [additional-tarballs]')
const input=resolve(output)
const release=join(root,'.work/npm-release')
const sha=(file,alg='sha256',format='hex')=>createHash(alg).update(readFileSync(file)).digest(format)
const json=file=>JSON.parse(readFileSync(file))
const sri=file=>'sha512-'+sha(file,'sha512','base64')
const write=(file,value)=>writeFileSync(file,JSON.stringify(value,null,2)+'\n')
const copy=(source,name)=>{
  const path=join(input,name)
  mkdirSync(dirname(path),{recursive:true})
  copyFileSync(source,path,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE)
  chmodSync(path,0o644)
  return path
}
const receipt=join(root,'examples/docs/reports/evidence/input-receipt.json')
const digest=sha(receipt)
assert.equal(digest,'5a78a7b21847c83656d665a22ec2f581a000b3f88da10f27769465d6fd2ba1e5')
const {sources,toolchain}=json(receipt)
assert.equal(Object.keys(sources).length,572)
assert(!existsSync(input),'Use a fresh output directory')
mkdirSync(input)
for(const [name,expected] of Object.entries(sources)) {
  assert.match(name,/^(apps|bench)\//)
  const file=copy(join(original,name),name)
  assert.equal(sha(file),expected,name)
}
const linux=lab && join(lab,'linux-arm64')
for(const [file,name,key] of [
  ['node-v26.15.1-linux-arm64.tar.gz','node.tgz','node'],
  ['atomic/libatomic.so.1','libatomic.so.1','atomic']
]) {
  const src=join(original,name)
  const path=copy(existsSync(src)?src:join(linux,file),name)
  assert.equal(sha(path),toolchain[key])
}

// Keep the original worker and analyzer available for historical replays.
// Apply only the checked-in experiment changes to fresh copies.
const analyzer=copy(join(root,'bench/launch/analyze.mjs'),'bench/launch/analyze.mjs')
assert.equal(sha(analyzer),'994e4b6cec8877941f0fa4cc6f92ecb07bcf5b707675e8a50b7dcdb105f5065e')
const patch=join(import.meta.dirname,'launch.patch')
execFileSync('patch',['-p1','-F0','-i',patch],{cwd:input,stdio:'inherit'})
const runner=Object.fromEntries(['worker.mjs','analyze.mjs','build.sh'].map(file=>[file,sha(join(input,'bench/launch',file))]))
for(const file of Object.keys(sources).filter(p=>p.startsWith('apps/vessel/')))
  copy(join(input,file),file.replace('apps/vessel/','apps/reference/'))

const {framework,runtimes}=json(join(release,'manifest.json'))
const runtime=runtimes['linux-arm64']
// These internal builds share one preview version. Pin each exact archive.
// Identify each independent measurement by its full archive hash.
const accepted=[
  'sha512-pLZJI2vgqFthrlrOB6R/HeT/moysgi5JP+aSQME5b3cCcEsksVt2DAJbOuvr1QV+obOTkZONnCr0UWcJDe8KgQ==',
  'sha512-l0ney6lC3MAkPw/BwznJ21EL2S8t/aLuKjAqrAhyZFvC9/AWNXluLQXmQhkANG3i++1M8K3cvuAs615OCGoiGw==',
  'sha512-Xebj1R/UnsqWNhYjUUUJ04LUov394qxBi7mVa+KoX7GAV4ZaaVMNiYAwj4Tqysz4+GIrKvhltCnoginaWU2x/w==',
  'sha512-z3tB+3Cj0JNeHhNp1VLHyDJmVWbITNPWDuv5V4ba7/UMHfVYvwNwSIoOnYRiear6zpAK1x/f0bBvcpSxANv4FQ=='
]
assert.ok(accepted.includes(framework.integrity),'Use one of the measured preview archives')
const expected={
  reference:'sha512-yjtOs5KG0RaJD9UC8sRAQzlJKI2c2bruL+HicjRXe/eTNlvS2r/r0dukMENFihtfTBUiJ0Om/jX3JLVQtRs4mg==',
  vessel:framework.integrity,
  runtime:'sha512-mCHNuF8ovhH67n2vAlCZa9k9YWLFnl/N3gVRR/XXEnojxzLkYxT+lnlFe9xtee0HLF3J6QGyWyE4kMwtvOaHTg=='
}
assert.equal(framework.filename,'vessel-react-0.2.0-alpha.19.tgz')
assert.equal(runtime.filename,'vessel-react-runtime-linux-arm64-0.2.0-alpha.3.tgz')
for(const [id,source,version] of [
  ['vessel',join(release,framework.filename),'0.2.0-alpha.19'],
  ['reference',reference,'0.2.0-alpha.18']
]) {
  const dir=join(input,'apps',id)
  const sdk=copy(source,'apps/'+id+'/vendor/vessel-react.tgz')
  assert.equal(sri(sdk),expected[id])
  const meta=JSON.parse(execFileSync('tar',['-xOf',sdk,'package/package.json']))
  assert.equal(meta.name,'vessel-react')
  assert.equal(meta.version,version)
  const manifest=join(dir,'package.json'),lock=join(dir,'package-lock.json')
  const pkg=json(manifest),tree=json(lock)
  const pin=tree.packages['node_modules/vessel-react']
  assert.equal(pin.version,'0.2.0-alpha.6')
  // In particular, neither the React nor the compiler dependency tree
  // changes between the two Vessel SDKs and the original app.
  for(const key of ['dependencies','peerDependencies']) assert.deepEqual(meta[key],pin[key])
  const resolved='file:vendor/vessel-react.tgz'
  pkg.dependencies[meta.name]=tree.packages[''].dependencies[meta.name]=resolved
  Object.assign(pin,{resolved,version,integrity:expected[id]})
  write(manifest,pkg)
  write(lock,tree)
}
const host=copy(join(release,runtime.filename),'apps/vessel/vendor/'+runtime.filename)
assert.equal(sri(host),expected.runtime)

// npm ci reads the cached tarballs by integrity. No npm config, tokens,
// log files or unlisted files from the source checkout enter the container.
const caches=[join(original,'cache'),join(root,'.work/npm'),join(process.env.HOME,'.npm')]
if(lab) caches.push(join(lab,'npm'),join(linux,'npm'))
const staged=new Set(),locks={}
for(const id of ['vessel','reference','next','pages','router','start']) {
  const file=join(input,'apps',id,'package-lock.json')
  locks[id]=sha(file)
  for(const [key,entry] of Object.entries(json(file).packages)) {
    if(!key || key==='node_modules/vessel-react' || staged.has(entry.integrity)) continue
    if(![['os','linux'],['cpu','arm64'],['libc','glibc']].every(([field,target])=>{
      const list=entry[field]
      return !list || (!list.includes('!'+target) && (list.includes(target)||list.every(s=>s.startsWith('!'))))
    })) continue
    // lightningcss lists both libc variants as optional. The image is glibc.
    if(key==='node_modules/lightningcss-linux-arm64-musl') continue
    assert.match(entry.integrity,/^sha512-/)
    const hash=Buffer.from(entry.integrity.slice(7),'base64').toString('hex')
    const location=join('_cacache/content-v2/sha512',hash.slice(0,2),hash.slice(2,4),hash.slice(4))
    const paths=caches.map(cache=>join(cache,location))
    if(archives) paths.push(join(archives,basename(entry.resolved)))
    const source=paths.find(existsSync)
    assert(source,'Missing locked tarball for '+entry.resolved)
    const path=copy(source,join('cache',location))
    assert.equal(sri(path),entry.integrity,key)
    staged.add(entry.integrity)
  }
}
const details={original:digest,toolchain,files:Object.keys(sources).length,dependencies:staged.size,
  archives:expected,runtime:sha(host),locks,runner,patch:sha(patch)}
write(join(input,'peers.json'),details)
console.log('Verified',details.files,'original source files and',staged.size,'locked packages')
