// A native build must be able to reproduce its notices offline. V8's crates.io
// source bundle excludes LICENSE* files. Pin the texts from the revisions of
// each submodule in rusty_v8 v158.1.0, including optional engine components.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
const repo=resolve(import.meta.dirname,'../..')
const base=join(repo,'.work/standalone/v8-evaluate')
const licenseDir=join(base,'notices')
const lock=JSON.parse(readFileSync(join(import.meta.dirname,'notice-lock.json')))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const verify=(path,expected)=>{
  const bytes=readFileSync(path)
  assert.equal(sha(bytes),expected,'Notice input changed: '+path)
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes)
}

function get({name,url,format,sha256}){
  assert(/^[a-zA-Z0-9_.+-]+$/.test(name))
  const file=join(licenseDir,name)
  if(!existsSync(file)){
    const link=new URL(url)
    assert(['https://raw.githubusercontent.com','https://chromium.googlesource.com'].includes(link.origin))
    const raw=execFileSync('curl',['-q','--proto','=https','-fsSL','--max-time','60','--retry','2',url],{maxBuffer:2<<20})
    const bytes=format==='base64'?Buffer.from(raw.toString(),'base64'):raw
    assert.equal(sha(bytes),sha256,name)
    writeFileSync(file,bytes,{flag:'wx'})
  }
  verify(file,sha256)
}

export function notices(){
  const body=[]
  // Match the versions of the non-VM libraries used by the compact build.
  const core=verify(join(repo,'packages/blessjs/bin/standalone/darwin-arm64/licenses.txt'),
    '235d4f2861a6320f6bd3f6a7e3b43efad5b3d5442f961acb20526113d1c221de')
  const start=core.indexOf('SQLite 3.55.0 (public domain')
  assert(start>0&&core.includes('Blood 0.0.19')&&core.includes('curl 8.24.0'))
  body.push('Vessel standalone • Blood 0.0.19 • V8 15.8.62.23-rusty',
    'Third-party notices. This inventory includes optional components of the engine and the complete Rust standard library notice.',
    core.slice(start),
    'V8 and its build inputs • rusty_v8 v'+lock.v8,
    'The Chromium Authors’ license also covers Chromium PartitionAlloc code in the engine sources.')
  for(const {name,url,sha256} of lock.pinned){
    body.push(name+'\n'+url+'\n'+verify(join(licenseDir,name),sha256))
  }
  // Include the exact set pinned by the published temporal_capi lock,
  // including code generators. Cargo has already verified the crate archives.
  const primary='temporal_capi-'+lock.temporal
  const crates=verify(join(base,primary,'Cargo.lock'),lock.cargo).split('[[package]]').slice(1).map(s=>
    s.match(/\nname = "(.+?)"/)[1]+'-'+s.match(/\nversion = "(.+?)"/)[1]).sort()
  const names=new Set(Object.keys(lock.crates).map(k=>k.split('/')[0]))
  assert.deepEqual([...names].sort(),crates)
  const src=join(base,'cargo-home/registry/src')
  const cache=readdirSync(src).filter(f=>f.startsWith('index.crates.io-'))
  assert.equal(cache.length,1)
  const parts=new Map()
  for(const [path,digest] of Object.entries(lock.crates)){
    const pathRoot=path.startsWith(primary+'/')?base:join(src,cache[0])
    if(!parts.has(digest))parts.set(digest,{files:[],text:verify(join(pathRoot,path),digest)})
    else verify(join(pathRoot,path),digest)
    parts.get(digest).files.push(path)
  }
  body.push('Temporal C API '+lock.temporal+' and dependencies')
  for(const {files,text} of parts.values())body.push(files.join('\n')+'\n\n'+text)
  body.push('Rust '+lock.rust+' • COPYRIGHT-library.html',
    verify(join(base,'sdk/share/doc/rust/COPYRIGHT-library.html'),lock.rustStd))
  const joined=body.join('\n\n')+'\n'
  assert(!joined.includes('\0')&&!joined.includes(repo)&&!joined.includes('/Users/'))
  return joined
}
if(process.argv[1]===import.meta.filename){
  assert(process.argv.slice(2).every(v=>v==='--fetch'))
  if(process.argv.includes('--fetch')){
    mkdirSync(licenseDir,{recursive:true})
    for(const entry of lock.pinned)get(entry)
  }
  const data=notices()
  console.log({sources:lock.pinned.length,temporalFiles:Object.keys(lock.crates).length,bytes:Buffer.byteLength(data),sha256:sha(data)})
}
