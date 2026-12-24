// Compare both linkers on a large graph deliberately containing identical
// spellings with different destinations, ESM/CJS interop, TS aliases,
// side effects, CSS modules, file reads, nested errors and package changes.
import assert from 'node:assert/strict'
import {join,dirname} from 'node:path'
import {mkdirSync,mkdtempSync,realpathSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {pathToFileURL} from 'node:url'
import {artifacts,root,here,text,print,stamp,label,evidence,json,save,make,digest,hash,replay,recording} from './shared.mjs'
import {create} from './create.mjs'
import {bundles,inspectPack} from './pack.mjs'
import {optimizeLinker} from './compiler.mjs'

const output=tag=>join(evidence,'compiler',label(tag))
const load=p=>import(pathToFileURL(p).href)
const baseline=join(evidence,'call01/link-baseline.txt')
async function run(tag,pack){
  const out=make(output(tag))
  const base=realpathSync(mkdtempSync(join(tmpdir(),'vessel-link-')))
  const app=join(base,'matrix')
  const input=pack==='local'?join(artifacts,'packages'):bundles(pack)
  const meta=pack==='local'?json(join(input,'manifest.json')):inspectPack(pack)
  const {source,log}=recording()
  for(const f of [import.meta.filename,join(here,'create.mjs'),join(here,'resolver.mjs'),join(here,'compiler.mjs'),baseline])log(f)
  const r={tag,pack,started:stamp(),framework:meta.framework.sha256,source,checks:[],passed:false}
  const note=()=>writeFileSync(join(out,'cases.json'),print(r))
  const write=(path,data)=>{
    mkdirSync(dirname(join(app,path)),{recursive:true})
    writeFileSync(join(app,path),data)
  }
  const dep=(at,release,value)=>{
    const p=at+'node_modules/controls/'
    write(p+'package.json',print({name:'controls',version:release,license:'MIT',
      exports:{'edge-light':'./edge.mjs',default:'./server.cjs'},sideEffects:false}))
    write(p+'edge.mjs','export default "'+value+'"')
    write(p+'server.cjs','module.exports=require("node:child_process")')
  }
  try{
    assert.equal(create(input,['matrix','--offline'],{cwd:base}),0)
    assert.equal(digest(join(app,'vendor/vesseljs.tgz')),meta.framework.sha256)
    const sdk=join(app,'node_modules/vesseljs/src')
    const linker=join(sdk,'standalone/bundle.mjs')
    const plan=join(sdk,'standalone/resolver.mjs')
    assert.equal(digest(plan),digest(join(here,'resolver.mjs')))
    assert.equal(text(linker),optimizeLinker(text(baseline)))
    for(const part of ['app','public'])rmSync(join(app,part),{force:true,recursive:true})
    const {discover}=await load(join(sdk,'routes.mjs'))
    const original=await load(save(join(sdk,'standalone/reference.mjs'),text(baseline)))
    const packed=await load(linker)
    const baseConfig=json(join(app,'tsconfig.json'))
    const route=to=>write('tsconfig.json',print({...baseConfig,compilerOptions:{
      ...baseConfig.compilerOptions,paths:{'@mix/*':['./lib/'+to+'/*']}}}))
    route('one')
    for(const name of ['one','two'])write('lib/'+name+'/source.ts','export const tag = "TAG_'+name+'"')
    dep('','1.0.0','TOP_LEVEL')
    dep('app/b/','2.0.0','NESTED_LEVEL')
    write('node_modules/dual/package.json',print({name:'dual',version:'1.0.0',main:'index.cjs'}))
    write('node_modules/dual/index.cjs','Object.defineProperty(exports,"__esModule",{value:true});exports.default="DUAL_DEFAULT"')
    write('node_modules/policy/package.json',print({name:'policy',version:'1.0.0',sideEffects:['./active.js']}))
    write('node_modules/policy/active.js','console.info("INTENTIONAL_SIDE_EFFECT")')
    write('node_modules/policy/removed.js','console.info("REMOVED_SIDE_EFFECT")')
    write('app/layout.tsx','export default function Layout({children}) {return <section>{children}</section>}')
    write('app/card.module.css','.title { color: #990020 }')
    write('lib/ticket.txt','NEW TICKET')
    const body=`import {readFile} from 'node:fs/promises'
import {tag} from '@mix/source'
import form from "controls"
import shared from "dual"
import css from "../../card.module.css"
import 'policy/active'
import 'policy/removed'
export async function load(){return {form,tag,shared,text:await readFile("lib/ticket.txt","utf8")}}
export default function Page({data}) {return <div className={css.title}>{data.text}</div>}`
    for(const group of ['a','b'])for(let i=0;i<35;i++)write('app/'+group+'/take-'+i+'/page.tsx',body)
    const pages=()=>discover(app)
    const compare=async(name,required,absent=[])=>{
      const manifest=pages()
      assert.equal(manifest.routes.length,70)
      const a=await original.bundle(app,manifest)
      const b=await packed.bundle(app,manifest)
      assert.equal(hash(a.source),hash(b.source))
      assert.deepEqual(b.inputs,a.inputs)
      assert.deepEqual(b.notices,a.notices)
      for(const marker of required)assert(b.source.includes(marker),marker)
      for(const marker of absent)assert(!b.source.includes(marker),marker)
      r.checks.push({name,status:'same',source:hash(b.source),inputs:hash(print(b.inputs)),notices:hash(print(b.notices))})
      console.log('same',name)
      note()
    }
    await compare('conditional exports, internal JSX, CSS, same-named packages and literal FS',
      ['TAG_one','TOP_LEVEL','NESTED_LEVEL','DUAL_DEFAULT','INTENTIONAL_SIDE_EFFECT','NEW TICKET'],['REMOVED_SIDE_EFFECT','TAG_two'])
    route('two')
    dep('app/b/','2.1.0','UPDATED_LEVEL')
    write('lib/ticket.txt','REVISED TICKET')
    await compare('changed TypeScript paths, package and text',
      ['TAG_two','TOP_LEVEL','UPDATED_LEVEL','REVISED TICKET'],['NESTED_LEVEL','NEW TICKET','TAG_one'])
    write('app/a/package.json',print({sideEffects:false,type:'module'}))
    write('app/b/package.json',print({sideEffects:['*.tsx'],type:'commonjs'}))
    await compare('nested package scopes and side effect policy',['TAG_two','UPDATED_LEVEL','TOP_LEVEL'])
    const path='app/b/take-3/page.tsx'
    write(path,'import { read } from "./leaf.server"; export const load = read; export default function Page(){return null}')
    const fail=async(name,content,pattern)=>{
      write('app/b/take-3/leaf.server.ts',content)
      const failures=[]
      for(const api of [original,packed]){
        const message=await api.bundle(app,pages()).then(()=>null,e=>e.message)
        assert(message)
        assert.match(message,pattern)
        assert(message.includes(path)&&message.includes('leaf.server.ts'))
        assert(!message.includes(app))
        failures.push(message)
      }
      assert.equal(failures[1],failures[0])
      r.checks.push({name,status:'rejected',message:failures[0]})
      console.log('rejected',name)
      note()
    }
    await fail('unsupported builtin','export {spawn as read} from "node:child_process"',/Unsupported Node import/)
    await fail('native addon','export {read} from "./volume.node"',/Native addon/)
    await fail('dynamic module','export function read(name){return import(name)}',/dynamic module path/)
    await fail('unsupported FS operation','import {readFile} from "node:fs/promises";export function read(p){return readFile(p,"utf8")}',/literal/)
    await fail('unresolved dependency','export {read} from "not-installed-here"',/resolve/)
    write('app/b/take-3/leaf.server.ts','export const read = async () => "RECOVERED"')
    await compare('repaired import after five rejected builds',['RECOVERED','TAG_two'])
    r.passed=true
  }catch(error){
    r.failure=error.stack.replaceAll(base,'<project>').replaceAll(root,'<workspace>').slice(0,1400)
    throw error
  }finally{
    r.ended=stamp()
    note()
    rmSync(base,{recursive:true,force:true})
  }
}
export function audit(tag){
  const r=json(join(output(tag),'cases.json'))
  replay(r.source)
  assert(r.tag===tag&&r.passed&&r.ended>r.started)
  assert.equal(r.checks.filter(x=>x.status==='rejected').length,5)
  assert.equal(new Set(r.checks.filter(x=>x.status==='same').map(x=>x.source)).size>=3,true)
  assert.equal(r.checks.length,9)
  return r
}
if(process.argv[1]===import.meta.filename){
  const [tag,pack]=process.argv.slice(2)
  if(pack!=='--check')await run(tag,pack)
  console.log('Verified',audit(tag).checks.length,'graph checks')
}
