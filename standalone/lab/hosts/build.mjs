// Lab only. Rebuild the same Blood transport and C bindings in a private
// directory. Keep production source, packages and benchmark inputs untouched.
import { bloodVersion, macCompiler } from '../../../native/toolchain.mjs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {copyFileSync,constants,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,relative} from 'node:path'
import {crc32} from 'node:zlib'

const [label,engine,...names]=process.argv.slice(2)
const target=names[0]?.startsWith('--linux-')?names.shift().slice(2):'darwin-arm64'
assert(['darwin-arm64','linux-arm64','linux-x64'].includes(target))
const mac=target==='darwin-arm64'
assert(mac||engine!=='apple')
assert(process.platform==='darwin' && process.arch==='arm64')
assert(label&&/^[a-z0-9-]+$/.test(label))
assert(['apple','v8','v8-batch'].includes(engine))
const root=process.cwd(),here=import.meta.dirname
const dir=join(root,'.work/standalone')
const study=join(dir,'lab-'+label)
const joinHere=name=>join(here,name)
const src=join(study,'src'),lib=join(study,'lib')
const blood=macCompiler
const name=engine==='apple'?'macOS JavaScriptCore':'V8 15.8.62.23-rusty'
mkdirSync(study)
for(const folder of [src,lib,join(study,'service'),join(study,'home')])mkdirSync(folder)
const hash=data=>createHash('sha256').update(data).digest('hex')
const digest=path=>hash(readFileSync(path))
const text=path=>readFileSync(path,'utf8')
const json=path=>JSON.parse(text(path))
const cmd=(file,...args)=>execFileSync(file,args,{cwd:study,encoding:'utf8',maxBuffer:8<<20,timeout:180000,
    env:{...process.env,BLOOD_CPU:'generic',BLOOD_CALLS:'0',HOME:join(root,'.work/blood/home'),
         MACOSX_DEPLOYMENT_TARGET:'15.0',ZERO_AR_DATE:'1'}}).trim()
const appPaths={
  'listening-room':json('standalone/evidence/bench/release-primary/run.json').savedExecutable,
  ...Object.fromEntries(['dynamic-hello','record-shop','greetings-full','stress','starter'].map(n=>
    [n,'standalone/artifacts/final/'+target+'/'+n]))
}
const sources={}
function record(path){
  sources[relative(root,path)]=digest(path)
  return path
}
function change(s,pattern,replacement){
  const out=s.replace(pattern,replacement)
  assert.notEqual(out,s,String(pattern))
  return out
}
const recordLab=file=>record(joinHere(file))
recordLab('build.mjs')
for(const file of ['chunks','routes','http']){
  copyFileSync(record('native/src/'+file+'.blood'),join(src,file+'.blood'))
}
for(const file of readdirSync('standalone/native/src').filter(f=>f.endsWith('.blood'))){
  let data=text(record('standalone/native/src/'+file))
  if(file==='server.blood'){
    data=change(data,'@BLOOD_VERSION@',bloodVersion)
    data=change(data,'QuickJS-NG 0.18.0',name+' LAB ONLY')
    // This trusted-input experiment must never bind an external interface.
    data=change(data,'(host != "127.0.0.1" && host != "0.0.0.0")','host != "127.0.0.1"')
    data=data.replaceAll('127.0.0.1|0.0.0.0','127.0.0.1').replaceAll('127.0.0.1 or 0.0.0.0','127.0.0.1')
  }
  writeFileSync(join(src,file),data)
}
const recipe=text(record('standalone/native/package.blood'))
const apple=engine==='apple'
const pkg=apple?change(recipe,'"SystemConfiguration"','"SystemConfiguration", "JavaScriptCore"'):
  change(change(recipe,'"SystemConfiguration"','"SystemConfiguration", "Security"'),'"bridge"','"bridge", "v8", "temporal", "c++"')
writeFileSync(join(study,'package.blood'),pkg)
copyFileSync(recordLab('adapter.h'),join(study,'adapter.h'))
for(const file of readdirSync('standalone/engine').filter(f=>/\.(h|c)$/.test(f))){
  let data=text(record('standalone/engine/'+file))
  if(file==='engine.h')data=change(data,'<quickjs.h>','"adapter.h"')
  if(apple && file==='worker.c'){
    // The public C API drains microtasks on the way out of a call. It has
    // no QuickJS-style job iterator, heap meter or turn interrupt. Drop the
    // dependent code explicitly in the private copy and reject VM metrics.
    data=change(data,/static int interrupt\([^]*?(?=static void report_error)/,'')
    data=change(data,/void drain_jobs\([^]*?(?=static NATIVE\(executing\))/,'')
    data=change(data,/    JS_SetMemoryLimit[^]*?(?=    e->deadline)/,'')
    data=change(data,'e->metrics = output_file("BLESS_METRICS_FILE");',
      'if (getenv("BLESS_METRICS_FILE")) { fputs("VM metrics unavailable in the JSC lab.\\n",stderr); return false; }')
    data=change(data,/static void sample\([^]*?(?=static void loop)/,'')
    data=change(data,/        if \(e->metrics && now_ms.*\n.*double until = .*;/,'        double until = INFINITY;')
    data=change(data,/^ *if \(JS_IsJobPending.*\n/m,'')
    data=change(data,/^ *if \(e->metrics\) sample.*\n/m,'')
    data=change(data,/^ *drain_jobs\(e\);\n/gm,'')
  }
  writeFileSync(join(study,file),data)
}
copyFileSync(recordLab('conversions.c'),join(study,'conversions.c'))
if(apple)copyFileSync(recordLab('apple.c'),join(study,'apple.c'))
const v8=join(dir,'v8-evaluate')
const defines=['-DV8_TYPED_ARRAY_MAX_SIZE_IN_HEAP=0','-DV8_ARRAY_BUFFER_INTERNAL_FIELD_COUNT=2',
  '-DV8_ARRAY_BUFFER_VIEW_INTERNAL_FIELD_COUNT=2']
if(!apple){
  if(engine==='v8-batch')defines.push('-DBLESS_LAB_COALESCE')
  for(const file of ['prepare-v8.sh','pilot.cc'])recordLab(file)
  record(join(v8,'temporal_capi-0.2.3/Cargo.lock'))
  record(join(v8,'v8-158.1.0.crate'))
  copyFileSync(recordLab('chromium.cc'),join(study,'chromium.cc'))
}
function linkMac(){
  for(const library of ['curl','mbedtls','mbedx509','tfpsacrypto']){
    const file='lib'+library+'.a'
    copyFileSync(record(join(dir,'network/lib',file)),join(lib,file))
  }
  cmd('ar','rcs','lib/libvm.a',record(join(dir,'lib/sqlite3.o')))
  const cFlags=['-std=c11','-fvisibility=hidden','-fPIC','-D_GNU_SOURCE','-O3','-Wall','-Wextra','-Werror',
    '-isystem',join(dir,'network/include'),'-isystem',join(dir,'download/sqlite-amalgamation-3550000')]
  const objects=readdirSync(study).filter(n=>n.endsWith('.c')).sort().map(file=>{
    const obj=file.slice(0,-2)+'.o'
    cmd('clang',...cFlags,'-c',file,'-o',obj)
    return obj
  })
  const cppFlags=['-std=c++20','-O3','-fno-exceptions','-fno-rtti','-mmacosx-version-min=15.0',
    '-Wall','-Wextra','-Werror','-isystem',join(v8,'v8-158.1.0/v8/include'),
    ...defines]
  if(!apple){
    for(const file of ['libv8.a','libtemporal.a'])
      copyFileSync(record(join(v8,file)),join(lib,file),constants.COPYFILE_FICLONE)
    assert.equal(digest(join(lib,'libv8.a')),'70498bf00752fde03bf91c3f310770bd2aca108bf950ec13071b88a244430934')
    cmd('clang++',...cppFlags,'-c','chromium.cc','-o','chromium.o')
    objects.push('chromium.o')
  }
  cmd('ar','rcs','lib/libbridge.a',...objects)
  cmd(record(blood),'build','bless.main','-o','bless')
  if(!apple){
    // Static library OSO records can reveal the local checkout. Strip debug
    // records and local symbols and sign this private template again.
    cmd('/usr/bin/strip','-S','-x','bless')
    cmd('/usr/bin/codesign','--force','-s','-','--timestamp=none','bless')
    cmd('/usr/bin/codesign','--verify','--strict','bless')
  }
  const libraries=cmd('otool','-L','bless').split('\n').slice(1).map(line=>line.trim())
  assert(!libraries.some(s=>/node|quickjs|deno|bun\.dylib/i.test(s)))
  assert.equal(libraries.some(s=>s.includes('JavaScriptCore.framework/')),apple)
  const build={cFlags:cFlags.map(f=>f.replace(root,'.')),
    system:cmd('sw_vers','-productVersion'),compiler:cmd('clang','--version').split('\n')[0],
    libs:libraries}
  if(!apple)build.cppFlags=cppFlags.map(f=>f.replace(root,'.'))
  return build
}
const linux=mac?null:await import('./linux.mjs')
const native=mac?linkMac():linux.link({study,target,blood,record,recordLab,cmd,dir,defines,v8})
const build={label,engine,name,target,source:sources,command:process.argv.slice(2),...native,
  host:digest(join(study,'bless')),worker:digest(join(study,'worker.c')),apps:{}}
assert(!readFileSync(join(study,'bless')).includes(root),'Unexpected local build path')

// Reuse the unchanged assembly and signing functions in a private module.
// Only the notices (index 2) and inspection metadata (3) may differ.
const code=text(record('packages/blessjs/src/standalone/package.mjs'))
const methods=code.slice(code.indexOf('function extendLinkEdit('),code.indexOf('// A rebuild can replace'))
assert(methods.includes('function assemble('))
const modulePath=join(study,'pack.mjs')
writeFileSync(modulePath,[
  ...code.split('\n').filter(s=>s.startsWith('import ')&&s.includes("'node:")),
  ...code.split('\n').filter(s=>/^const (marker|sha256) = /.test(s)),
  methods,'export {assemble}\n'].join('\n'))
const {assemble}=await import(modulePath)
function unpack(bytes){
  const at=bytes.indexOf('BLESS-SINGLE-EXECUTABLE!')
  assert(at>0 && bytes.readUInt32LE(at+24)===1)
  const count=bytes.readUInt32LE(at+28)
  const offset=Number(bytes.readBigUInt64LE(at+32))
  const size=Number(bytes.readBigUInt64LE(at+40))
  assert(offset>at && offset+size<=bytes.length)
  const data=bytes.subarray(offset,offset+size)
  assert.equal(crc32(data),bytes.readUInt32LE(at+48))
  const items=[]
  for(let start=0;start<data.length;){
    const end=start+4+data.readUInt32LE(start)
    assert(end<data.length && data[end]===0)
    items.push(data.subarray(start+4,end))
    start=end+1
  }
  assert.equal(items.length,count)
  assert(count>4)
  return items
}
const defaults=mac?['listening-room','dynamic-hello','record-shop']:['dynamic-hello','record-shop']
for(const app of names.length?names:defaults){
  assert(Object.hasOwn(appPaths,app))
  const path=appPaths[app]
  const original=readFileSync(path)
  const input=unpack(original)
  const items=input.slice()
  const info=JSON.parse(input[3])
  assert.equal(info.js,'QuickJS-NG 0.18.0')
  assert.equal(info.target,target)
  info.js=name
  info.blood=bloodVersion
  info.experimental=true
  const notice=apple?'LOCAL TEST ONLY. '+name+' supplied by macOS.\n\n':
    'LOCAL EXPERIMENT ONLY. Do not redistribute this build.\n'+name+'\n'+
    ['inputs/v8-LICENSE','inputs/rusty_v8-LICENSE','temporal_capi-0.2.3/LICENSE-MIT']
      .map(file=>text(record(join(v8,file)))).join('\n\n')+'\n\n'
  items[2]=Buffer.from(notice+execFileSync('sh',[record('standalone/native/notices.sh')],{encoding:'utf8',maxBuffer:4<<20}))
  info.sizes.licenses=items[2].length
  items[3]=Buffer.from(JSON.stringify(info,null,2)+'\n')
  const data=Buffer.concat(items.map(item=>{
    const row=Buffer.alloc(item.length+5)
    row.writeUInt32LE(item.length)
    item.copy(row,4)
    return row
  }))
  const exe=join(study,'service',app)
  const out=assemble(join(study,'bless'),exe,{data,count:items.length},mac)
  const bytes=readFileSync(exe)
  assert(!bytes.includes(root),'Unexpected local build path in '+app)
  const final=unpack(bytes)
  assert.equal(final.length,input.length)
  for(const [i,value] of final.entries())assert.deepEqual(value,i===2||i===3?items[i]:input[i])
  const show=arg=>mac?cmd(exe,arg):linux.inspect(target,exe,arg)
  assert(show('--version').includes(name+' LAB ONLY'))
  assert.deepEqual(JSON.parse(show('--inspect')),info)
  build.apps[app]={original:hash(original),server:hash(input[1]),count:items.length,...out}
  console.log(app,out.bytes,out.sha256)
}
writeFileSync(join(study,'build.json'),JSON.stringify(build,null,2)+'\n')
console.log(label,'verified',name,build.host)
