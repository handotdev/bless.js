// Build one reusable host per target. This is a maintainer step. A developer
// installing the local package uses prebuilt hosts in bin/standalone/.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync} from 'node:fs'
import {join} from 'node:path'
import {area,here,root,work,evidence,targets,engine,stamp,make,label,text,json,
  path,file,digest,hash,print,copy,save,recording,replace,replay} from './shared.mjs'
import {setHostId} from './host-id.mjs'
import {bloodVersion,macCompiler as blood,runtimeVersion as version} from '../../native/toolchain.mjs'
import {transports,transport} from './transport.mjs'
import {directCalls} from './callbacks.mjs'
import {transfers,delivery} from './delivery.mjs'
import {notices} from './notices.mjs'
import {link} from '../lab/hosts/linux.mjs'

const lab=join(root,'standalone/lab/hosts')
const v8=join(work,'v8-evaluate')
const v8Hashes={
  'darwin-arm64':'70498bf00752fde03bf91c3f310770bd2aca108bf950ec13071b88a244430934',
  'linux-arm64':'859e5a90a5a2f7d88f429f3e33912aa1b725d8fb35481edbbb694379415bd287',
  'linux-x64':'5ca01bfadbdfe887340ce138c97ec59b2f1efa2c554509e8027c990086dd7c97'
}
export const stage=(run,target)=>join(area,'hosts',label(run),target)
export const receipt=(run,target)=>join(evidence,'hosts',label(run),target+'.json')
export const runtime=(run,target)=>join(stage(run,target),'runtime')

// Keep the descriptor layout, C symbols and legacy private headers stable.
// The CLI, help, diagnostics and primary environment names are public.
function server(source){
  source=replace(source,'Bless standalone 0.1.0-alpha.1 / Blood @BLOOD_VERSION@ / QuickJS-NG 0.18.0',
    'Vessel standalone '+version+' / Blood '+bloodVersion+' / '+engine)
  source=replace(source,'Bless standalone','Vessel standalone')
  source=replace(source,'std.sys.Env.var("BLESS_WORKERS") ?? "1"',
    'std.sys.Env.var("VESSEL_WORKERS") ?? (std.sys.Env.var("BLESS_WORKERS") ?? "1")')
  source=replace(source,'One JS worker by default.','One V8 worker by default. Use VESSEL_WORKERS or --workers to change it.')
  return source
}
function native(file,input){
  let code=input.replaceAll(/(?<!X-)Bless\b/g,'Vessel').replaceAll('bless build','vessel build')
  if(file==='engine.h')code=replace(code,'<quickjs.h>','"adapter.h"')
  if(file==='worker.c'){
    for(const key of ['TRACE_FILE','METRICS_FILE']){
      code=replace(code,'output_file("BLESS_'+key+'")',
        'output_file(getenv("VESSEL_'+key+'") ? "VESSEL_'+key+'" : "BLESS_'+key+'")')
    }
    code=replace(code,'if (getenv("BLESS_DEBUG"))','if (getenv("VESSEL_DEBUG") || getenv("BLESS_DEBUG"))')
  }
  if(file==='fetch.c')code=replace(code,'const char *ca=getenv("BLESS_CA_FILE");',
    'const char *ca=getenv("VESSEL_CA_FILE");\n        if (!ca) ca=getenv("BLESS_CA_FILE");')
  return code
}
function mac({study,lib,cmd,record,defines}){
  for(const name of ['curl','mbedtls','mbedx509','tfpsacrypto']){
    const f='lib'+name+'.a'
    copy(record(join(work,'network/lib',f)),join(lib,f))
  }
  // The compact VM archive also contains SQLite. Select the SQLite object
  // alone. No QuickJS object participates in a Vessel V8 link.
  cmd('ar','rcs','lib/libvm.a',record(join(work,'lib/sqlite3.o')))
  const flags=['-std=c11','-fvisibility=hidden','-fPIC','-D_GNU_SOURCE','-O3','-Wall','-Wextra','-Werror',
    '-isystem',join(work,'network/include'),'-isystem',join(work,'download/sqlite-amalgamation-3550000')]
  const objects=readdirSync(study).filter(n=>n.endsWith('.c')).sort().map(f=>{
    const name=f.slice(0,-2)+'.o'
    cmd('clang',...flags,'-c',f,'-o',name)
    return name
  })
  const cpp=['-std=c++20','-O3','-fno-exceptions','-fno-rtti','-mmacosx-version-min=15.0',
    '-Wall','-Wextra','-Werror','-isystem',join(v8,'v8-158.1.0/v8/include'),...defines]
  for(const f of ['libv8.a','libtemporal.a'])copy(record(join(v8,f)),join(lib,f))
  cmd('clang++',...cpp,'-c','chromium.cc','-o','chromium.o')
  cmd('ar','rcs','lib/libbridge.a',...objects,'chromium.o')
  cmd(record(blood),'build','bless.main','-o','bless')
  // Remove debug paths and local symbols before issuing the ad hoc signature.
  cmd('/usr/bin/strip','-S','-x','bless')
  const uuid=setHostId(join(study,'bless'))
  cmd('/usr/bin/codesign','--force','-s','-','--timestamp=none','--identifier','org.vessel.runtime','bless')
  cmd('/usr/bin/codesign','--verify','--strict','bless')
  const libs=cmd('otool','-L','bless').split('\n').slice(1).map(s=>s.trim())
  assert(libs.length&&libs.every(s=>/^\/(usr\/lib|System\/Library)\//.test(s)))
  assert(libs.every(s=>!/node|quickjs|deno|bun\.dylib|JavaScriptCore/i.test(s)))
  const scrub=f=>f.replace(root,'.')
  return {compiler:cmd('clang','--version').split('\n')[0],system:cmd('sw_vers','-productVersion'),
    uuid,libs,linkInputs:readdirSync(lib).sort().map(f=>file(join(lib,f))),
    flags:flags.map(scrub),cpp:cpp.map(scrub),minOS:cmd('vtool','-show-build','bless').match(/minos ([\d.]+)/)?.[1]}
}

export function buildHost(run,target,variant){
  assert(targets.includes(target))
  assert(['base','headers','values','fast','dispatch','clock','core',...transports,...transfers].includes(variant))
  assert.equal(process.platform+'-'+process.arch,'darwin-arm64')
  assert.equal(process.cwd(),root)
  const started=stamp()
  const study=make(stage(run,target))
  const lib=make(join(study,'lib'))
  const {source,log:record}=recording()
  const recordLab=f=>record(join(lab,f))
  for(const f of ['native/blood.version','native/toolchain.mjs','standalone/native/notices.sh'])record(f)
  for(const f of ['LICENSE','THIRD-PARTY-NOTICES.md','UNICODE-LICENSE.txt'])record('native/notices/'+f)
  for(const f of ['native.mjs','delivery.mjs','callbacks.mjs','host-id.mjs','transport.mjs','shared.mjs','notices.mjs','notice-lock.json'])record(join(here,f))
  for(const f of ['prepare-v8.sh','pilot.cc','linux.mjs'])recordLab(f)
  const cmd=(program,...args)=>execFileSync(program,args,{cwd:study,timeout:300000,encoding:'utf8',
    maxBuffer:12<<20,env:{PATH:'/usr/bin:/bin:/usr/sbin:/sbin',HOME:join(root,'.work/blood/home'),
      LANG:'en_US.UTF-8',BLOOD_CPU:'generic',BLOOD_CALLS:'0',MACOSX_DEPLOYMENT_TARGET:'15.0',ZERO_AR_DATE:'1'}}).trim()
  record(join(v8,'temporal_capi-0.2.3/Cargo.lock'))
  record(join(v8,'v8-158.1.0.crate'))
  const vm=join(v8,target==='darwin-arm64'?'':target,'libv8.a')
  assert.equal(digest(vm),v8Hashes[target])
  // Reuse only the unchanged library versions from the recorded compact host.
  const compact=json(record('standalone/evidence/release-final/release.json'))
  assert(compact.passed)
  const {sqlite,curl,mbedtls}=compact.hosts.find(host=>host.target===target)
  const recipe=text(record('standalone/native/package.blood'))
    .replace('"SystemConfiguration"','"SystemConfiguration", "Security"')
    .replace('"bridge"','"bridge", "v8", "temporal", "c++"')
  const code={}
  const dest=make(join(study,'src'))
  for(const f of ['chunks.blood','routes.blood','http.blood'])code[f]=text(record('native/src/'+f))
  for(const f of readdirSync('standalone/native/src').filter(n=>n.endsWith('.blood')).sort()){
    const content=text(record('standalone/native/src/'+f))
    code[f]=f==='server.blood'?server(content):content
  }
  const bridge={}
  for(const f of readdirSync('standalone/engine').filter(n=>/\.[ch]$/.test(n)).sort()){
    bridge[f]=native(f,text(record('standalone/engine/'+f)))
  }
  for(const f of ['adapter.h','conversions.c','chromium.cc'])bridge[f]=text(recordLab(f))
  const defines=['-DV8_TYPED_ARRAY_MAX_SIZE_IN_HEAP=0','-DV8_ARRAY_BUFFER_INTERNAL_FIELD_COUNT=2',
    '-DV8_ARRAY_BUFFER_VIEW_INTERNAL_FIELD_COUNT=2','-DBLESS_LAB_COALESCE']
  if(variant!=='base')specialize(bridge,['headers','values'].includes(variant)?variant:'fast',record)
  const read=name=>text(record(join(here,'v8',name)))
  const wire=transfers.includes(variant)?'wired':variant
  const active=transports.includes(wire)?'core':wire
  directCalls(bridge,read,['clock','core'].includes(active),['dispatch','core'].includes(active))
  delivery(bridge,read,variant)
  const definition=transport(wire,code,bridge,name=>text(record(join(here,'transport',name))),recipe)
  save(join(study,'package.blood'),definition)
  for(const [f,body] of Object.entries(code))save(join(dest,f),body)
  for(const [f,code] of Object.entries(bridge))save(join(study,f),code)
  const options={study,lib,cmd,record,defines,v8,dir:work,target,blood,recordLab}
  const build=target==='darwin-arm64'?mac(options):link(options)
  const output=make(runtime(run,target))
  const host=copy(join(study,'bless'),join(output,'vessel'))
  const bytes=readFileSync(host)
  assert(!bytes.includes(root)&&!bytes.includes('/Users/han/'),'Checkout path in host')
  assert(bytes.includes('Vessel standalone '+version+' / Blood '+bloodVersion+' / '+engine))
  assert(!bytes.includes('LAB ONLY')&&!bytes.includes('QuickJS-NG'))
  const notice=save(join(output,'licenses.txt'),notices())
  const locator=bytes.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(locator>0&&locator===bytes.lastIndexOf('BLESS-SINGLE-EXECUTABLE!'))
  const info={target,sha256:hash(bytes),blood:bloodVersion,js:engine,sqlite,curl,mbedtls,framework:'Vessel',version,locator,
    components:{staticEngine:'rusty_v8 158.1.0',temporal:'0.2.3',rust:'1.99.0'},
    shared:build.libs,licenseSha256:digest(notice)}
  save(join(output,'host.json'),print(info))
  const recordData={started,ended:stamp(),run,target,variant,source,build,info,bytes:bytes.length,
    bloodSource:Object.fromEntries(readdirSync(dest).sort().map(f=>[f,digest(join(dest,f))])),
    generated:Object.fromEntries(Object.keys(bridge).map(f=>[f,hash(bridge[f])]))}
  save(receipt(run,target),print(recordData))
  console.log('Vessel',version,target,variant,recordData.bytes,info.sha256)
  return recordData
}

function specialize(bridge,variant,record){
  // The immutable reference host is also used to measure each optimization.
  // Keep both experiments independent, with checked insertion points.
  const read=name=>text(record(join(here,'v8',name)))
  if(variant==='headers'||variant==='fast'){
    bridge['adapter.h']+='\n'+read('headers.h')
    bridge['chromium.cc']+='\n'+read('headers.cc')
    bridge['http.c']=replace(bridge['http.c'],/bool headers\(JSContext [^]*$/,read('headers.c'))
    let s=bridge['requests.c']
    s=replace(s,/            JSValue pair=JS_NewArray\(ctx\);[^]*?            JS_SetPropertyUint32\(ctx,pairs,i\+\+,pair\);/,
      '            if (!vessel_append_pair(ctx,pairs,i++,at,colon)) {\n'+
      '                JS_FreeValue(ctx,pairs);\n                return JS_EXCEPTION;\n            }')
    bridge['requests.c']=replace(s,'    JSValue pairs=request_headers(ctx,fields+2,r);',
      '    JSValue pairs=request_headers(ctx,fields+2,r);\n'+
      '    if (JS_IsException(pairs)) {\n'+
      '        if (JS_HasException(ctx)) JS_FreeValue(ctx,JS_GetException(ctx));\n'+
      '        free(r); reply(m->key,DROP,NULL,0); return;\n    }')
  }
  if(variant==='values'||variant==='fast'){
    let s=bridge['chromium.cc']
    s=replace(s,'    Global<Value> value;','    Global<Value> value;\n    Local<Value> *borrowed=nullptr;')
    s=replace(s,'return v->value.Get(c->vm);','return v->borrowed?*v->borrowed:v->value.Get(c->vm);')
    s=replace(s,'if(ordinary(v)){assert(v->owner==c);v->refs++;}',
      'if(ordinary(v)){\n        assert(v->owner==c);\n        if(v->borrowed)return wrap(c,*v->borrowed);\n        v->refs++;\n    }')
    s=replace(s,'assert(v->owner==c && v->refs);','assert(v->owner==c && v->refs && !v->borrowed);')
    s=replace(s,'void callback(const v8::FunctionCallbackInfo<Value>& args){',
      read('values.cc')+'\nvoid callback(const v8::FunctionCallbackInfo<Value>& args){')
    s=replace(s,/        JSValue values\[MaxArgs\];[^]*?for\(int i=0;i<n;i\+\+\)JS_FreeValue\(c,values\[i\]\);/,
      '        CallbackInputs inputs(c,args);\n        result=c->callbacks[index](c,JS_UNDEFINED,n,inputs.values);')
    s=replace(s,/const char \*JS_ToCStringLen\([^]*?(?=JSValue JS_GetGlobalObject)/,read('strings.cc'))
    s=replace(s,'    if(!raw(c,v)->NumberValue(c->current()).To(n))',
      '    if(JS_IsNumber(v)){*n=raw(c,v).As<v8::Number>()->Value();return 0;}\n    if(!raw(c,v)->NumberValue(c->current()).To(n))')
    bridge['chromium.cc']=s
  }
}

export function verifyHost(run,target,installed=runtime(run,target)){
  const r=json(receipt(run,target))
  assert.equal(r.run,run)
  assert.equal(r.target,target)
  assert.equal(r.info.version,version)
  assert.equal(r.info.blood,bloodVersion)
  assert.equal(r.info.js,engine)
  assert.equal(r.info.target,target)
  assert.equal(r.info.framework,'Vessel')
  assert.deepEqual(json(join(installed,'host.json')),r.info)
  assert.equal(digest(join(installed,'licenses.txt')),r.info.licenseSha256)
  assert.equal(digest(join(installed,'vessel')),r.info.sha256)
  assert.equal(r.source[path(join(v8,target==='darwin-arm64'?'':target,'libv8.a'))],v8Hashes[target])
  assert.equal(r.source['standalone/engine/worker.c'],digest('standalone/engine/worker.c'))
  replay(r.source)
  return r
}
if(import.meta.filename===process.argv[1]){
  const [run,platform,variant]=process.argv.slice(2)
  for(const t of platform==='all'?targets:[platform]){
    if(variant!=='--check')buildHost(run,t,variant)
    verifyHost(run,t)
  }
}
