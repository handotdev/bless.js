// Materialize the archived test drivers in a private .work subdirectory at
// the same depth. Changes to release identity, protocol, and system library
// names are explicit. No changes to the app assertions or latency bounds.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {here,root,hash,text,path,replace,save,make,label} from './shared.mjs'
const bench=['soak.mjs','shop-traffic.mjs']
const tests=['browser','shop','helpers','service','stress','integrity','parallel','budget',
  'lifecycle','cache','transport','https'].map(s=>s+'.mjs')
const platform=['isolate.mjs','Dockerfile','loopback.mjs','trust.mjs','inspect.mjs','measure.mjs',
  'controls.c','mac.mjs','mac.sb','regression.mjs']
const project=f=>join(root,'standalone',tests.includes(f)?'tests':bench.includes(f)?'bench':'container',f)
export const directory=tag=>join(root,'.work','vessel-'+label(tag))

function adapt(file,s,hosts){
  const update=(a,b)=>{s=replace(s,a,b)}
  s=s.replaceAll('application/vnd.bless+json','application/vnd.vessel+json')
    .replaceAll('BLESS_SHOP_DB','VESSEL_SHOP_DB').replaceAll('BLESS_METRICS_FILE','VESSEL_METRICS_FILE')
    .replaceAll('BLESS_WORKERS','VESSEL_WORKERS').replaceAll('BLESS_CA_FILE','VESSEL_CA_FILE')
  if(file==='lifecycle.mjs'){
    update('/Blood .*QuickJS-NG/','/Blood 0[.]0[.]19 .*V8 15[.]8[.]62[.]23-rusty/')
    s=s.replaceAll('BLESS_ORIGIN','VESSEL_ORIGIN')
  }
  if(file==='integrity.mjs'){
    update("'QuickJS-NG'","'V8','Rust','Temporal'")
    update("file,['--licenses'],{cwd:work","file,['--licenses'],{maxBuffer:8<<20,cwd:work")
  }
  if(file==='trust.mjs')update("from '../tests/https.mjs'","from './https.mjs'")
  if(file==='regression.mjs')s=s.replaceAll('standalone/artifacts/final/','standalone/artifacts/vessel/')
  if(file==='soak.mjs'||file==='mac.mjs')update("from '../tests/service.mjs'","from './service.mjs'")
  if(file==='mac.mjs'){
    update("from '../bench/shop-traffic.mjs'","from './shop-traffic.mjs'")
    update("join(ctx,'../tests/shop.mjs')","join(ctx,'shop.mjs')")
    update(/    assert\(linked\.every[^\n]+/,String.raw`    const allowed=new Set(['/usr/lib/libc++.1.dylib','/usr/lib/libSystem.B.dylib','/usr/lib/libz.1.dylib',
      ...['CoreFoundation','Security','SystemConfiguration'].map(name=>'/System/Library/Frameworks/'+name+'.framework/Versions/A/'+name)])
    assert.deepEqual(new Set(linked),allowed)`)
  }
  if(file==='isolate.mjs'){
    update("from '../bench/soak.mjs'","from './soak.mjs'")
    update("const work=join(root,'.work/standalone',target)",
      "const work=join(root,'.work/standalone/vessel/hosts','"+label(hosts)+"',target,'linux')")
    s=s.replaceAll("'starter','docs','landing'","'starter','crate','label-maker','landing'")
    update("const script=join(ctx,'../tests/',extra?'extras.mjs':shop?'shop.mjs':'browser.mjs')",
      "const script=extra?join(root,'standalone/vessel/ui.mjs'):join(ctx,shop?'shop.mjs':'browser.mjs')")
    update('lib[cmz]',String.raw`lib(?:[cmz]|stdc\+\+|gcc_s)`)
    update(String.raw`"0\.0\.0\.0"`,String.raw`"127\.0\.0\.1"`)
    update(String.raw`|\.bless|`,String.raw`|\.(?:bless|vessel)|`)
    s=s.replaceAll('maxBuffer:64*1024*1024','maxBuffer:256*1024*1024')
    update("const tag='bless-check-'","const tag='vessel-check-'")
    assert(s.includes("app==='record-shop'"))
  }
  if(file==='Dockerfile'){
    s=s.replaceAll('"0.0.0.0"','"127.0.0.1"')
    update('libm and libz','libm, libz, libstdc++ and libgcc_s')
  }
  return s
}
export function drivers(tag,hosts,write=false){
  const dir=directory(tag)
  if(write)make(dir)
  const sources={},materialized={}
  for(const file of [...tests,...bench,...platform]){
    const f=project(file)
    const input=text(f),result=adapt(file,input,hosts)
    sources[path(f)]=hash(input)
    materialized[file]=hash(result)
    if(write)save(join(dir,file),result)
  }
  for(const file of [import.meta.filename,join(here,'ui.mjs'),join(root,'tests/support.mjs'),
      ...['system','browser','fixture','http'].map(f=>join(root,'bench',f+'.mjs')),
      ...['http','browser'].map(f=>join(root,'standalone/examples/label-maker',f+'.mjs'))]){
    sources[path(file)]=hash(text(file))
  }
  return {sources,materialized}
}
