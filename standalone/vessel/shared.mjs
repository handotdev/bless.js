
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {join,resolve,dirname,relative,basename} from 'node:path'
import {constants,mkdirSync,copyFileSync,readFileSync,writeFileSync,readdirSync,statSync} from 'node:fs'

export const here=import.meta.dirname
export const root=resolve(here,'../..')
export const work=join(root,'.work/standalone')
export const area=join(work,'vessel')
export const artifacts=join(root,'standalone/artifacts/vessel')
export const evidence=join(root,'standalone/evidence/vessel')
export const version='0.2.0-alpha.1'
// Keep archived release readers pinned. Newly built hosts and SDKs carry
// their own version and never overwrite the measured alpha.1 distribution.
export const sdkVersion='0.2.0-alpha.2'
export const current=join(root,'standalone/production/packages')
export const engine='V8 15.8.62.23-rusty'
export const targets=['darwin-arm64','linux-arm64','linux-x64']
export const label=s=>{
  assert(typeof s==='string' && /^[a-z0-9][a-z0-9-]{1,62}$/.test(s),'Use a new lower-case run name.')
  return s
}
export const stamp=()=>new Date().toISOString()
export const path=f=>relative(root,f)
export const hash=(bytes,kind='sha256')=>createHash(kind).update(bytes).digest('hex')
export const digest=f=>hash(readFileSync(f))
export const file=f=>({name:basename(f),sha256:digest(f),bytes:statSync(f).size})
export const text=f=>readFileSync(f,'utf8')
export const json=f=>JSON.parse(text(f))
export const print=o=>JSON.stringify(o,null,2)+'\n'
export function make(dir){
  mkdirSync(dirname(dir),{recursive:true})
  mkdirSync(dir)
  return dir
}
export function copy(from,to){
  mkdirSync(dirname(to),{recursive:true})
  copyFileSync(from,to,constants.COPYFILE_EXCL|constants.COPYFILE_FICLONE)
  return to
}
export function save(target,data,mode=0o644){
  mkdirSync(dirname(target),{recursive:true})
  writeFileSync(target,data,{flag:'wx',mode})
  return target
}
export function files(dir,skip=()=>false){
  const list=[]
  function visit(base){
    for(const entry of readdirSync(base,{withFileTypes:true})){
      const name=join(base,entry.name)
      const rel=relative(dir,name)
      if(skip(rel,entry))continue
      if(entry.isDirectory())visit(name)
      else{
        assert(entry.isFile(),'Unexpected symlink or device '+name)
        list.push(rel)
      }
    }
  }
  visit(dir)
  return list.sort()
}
export function replace(input,match,value){
  const result=input.replace(match,()=>value)
  assert.notEqual(result,input,'Input no longer matches '+String(match))
  return result
}
export function recording(){
  const source={}
  function log(f){
    const p=resolve(root,f)
    const name=path(p)
    assert(!name.startsWith('../'))
    source[name]=digest(p)
    return p
  }
  return {source,log}
}
export function replay(source,cache=false){
  for(const [name,bytes] of Object.entries(source)){
    if(name.startsWith('.work/')&&!cache)continue
    assert.match(bytes,/^[0-9a-f]{64}$/)
    assert(!name.split('/').includes('..')&&!name.startsWith('/'))
    assert.equal(digest(join(root,name)),bytes,name)
  }
}
