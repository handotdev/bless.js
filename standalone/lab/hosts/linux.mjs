// Cross-generate Blood IR locally. Link and exercise C, C++ and Rust
// inside the same pinned Debian compiler as the original runtime.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {constants,copyFileSync,cpSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,dirname} from 'node:path'

const image='node:22.18.0-bookworm-slim@sha256:752ea8a2f758c34002a0461bd9f1cee4f9a3c36d48494586f60ffce1fc708e0e'
const docker=(...args)=>execFileSync('docker',args,{
  stdio:['ignore','pipe','inherit'],timeout:900000,encoding:'utf8',maxBuffer:1<<22
}).trim()
const platformOf=t=>t==='linux-arm64'?'linux/arm64':'linux/amd64'
const hash=data=>createHash('sha256').update(data).digest('hex')
export function link({study,target,blood,record,recordLab,cmd,dir,defines,v8}){
  assert(['linux-arm64','linux-x64'].includes(target))
  recordLab('linux.mjs')
  recordLab('prepare-linux.sh')
  const arch=target==='linux-arm64'?'aarch64':'x86_64'
  const triple=arch+'-unknown-linux-gnu',platform=platformOf(target)
  const context=join(study,'context')
  const probe=join(context,'probe')
  const out=join(study,'linux')
  mkdirSync(probe,{recursive:true})
  const copy=(from,to)=>{
    mkdirSync(dirname(to),{recursive:true})
    copyFileSync(from,to,constants.COPYFILE_FICLONE)
  }
  const ir=join(study,'ir')
  cmd(record(blood),'build','bless.main','--target',triple,'--emit','ir','-o','ir')
  const irNames=readdirSync(ir).filter(f=>f.endsWith('.ll')).sort()
  assert(irNames.length>0)
  const lines=[...irNames,'MANIFEST.txt'].map(f=>hash(readFileSync(join(ir,f)))+'  '+f+'\n').join('')
  writeFileSync(join(ir,'SHA256SUMS'),lines)
  cpSync(ir,join(probe,'ir'),{recursive:true})
  for(const file of readdirSync(study).filter(f=>/\.(h|c|cc)$/.test(f)))copy(join(study,file),join(probe,file))
  for(const f of ['link-linux.sh','pilot.cc'])copy(recordLab(f),join(probe,f))
  cpSync(join(v8,'v8-158.1.0/v8/include'),join(probe,'include'),{recursive:true})
  for(const file of ['libv8.a','libtemporal.a'])copy(record(join(v8,target,file)),join(probe,file))
  for(const file of ['qjs-0.18.0.tar.gz','sqlite-3550000.zip','curl-8.24.0.tar.gz','mbedtls-4.1.2.tar.bz2']){
    copy(record(join(dir,'download',file)),join(context,'.work/standalone/download',file))
  }
  for(const script of ['deps.sh','network.sh']){
    const path='standalone/engine/'+script
    copy(record(path),join(context,path))
  }
  // The compiler stage includes the release's dependency integrity checks.
  // Supply no app secrets, source checkout, node_modules or credentials.
  const original=readFileSync(record('standalone/native/Dockerfile'),'utf8')
  assert(original.includes('FROM '+image+' AS compiler'))
  const header=original.split('FROM compiler AS sanitizer')[0]
  assert(header.endsWith('standalone/engine/network.sh\n'))
  assert(defines.every(v=>/^-D[A-Z0-9_=]+$/.test(v)))
  const recipe=header+[
    'FROM compiler AS experiment',
    // Link in a disposable mount so each compiler refresh doesn't cache another copy of V8.
    'RUN --network=none --mount=type=bind,source=probe,target=/build/probe,rw sh probe/link-linux.sh '+triple+' '+defines.join(' '),
    'FROM scratch',
    'COPY --from=experiment /out /',''
  ].join('\n')
  writeFileSync(join(context,'Dockerfile'),recipe)
  docker('build','--platform',platform,'--progress=plain','--output','type=local,dest='+out,context)
  const text=f=>readFileSync(join(out,f+'.txt'),'utf8').trim()
  const libs=text('dynamic').split('\n').filter(s=>s.includes('(NEEDED)')).map(s=>s.match(/\[(.+?)\]/)[1])
  assert(libs.includes('libc.so.6')&&libs.includes('libz.so.1'))
  assert(libs.every(l=>/^(lib[cmz]|libstdc\+\+|libgcc_s|ld-linux-[a-z0-9_-]+)\.so\.\d+$/.test(l)),libs.join(' '))
  copy(join(out,'bless'),join(study,'bless'))
  return {ir:hash(lines),triple,platform,system:text('system'),compiler:text('compiler').split('\n')[0],
    defines,recipe:hash(recipe),libs,linkInputs:text('links').split('\n'),test:text('pilot'),image}
}

// The file inspection uses a development container. A separate test checks
// service startup with no Node binary or shell in the serving image.
export function inspect(target,exe,arg){
  assert(['--version','--inspect'].includes(arg))
  return docker('run','--rm','--platform',platformOf(target),'--network','none','--pull=never',
    '--cap-drop=ALL','--read-only','--security-opt','no-new-privileges',
    '--user','65532:65532','--mount','type=bind,source='+exe+',target=/srv/lab,readonly',
    '--entrypoint','/srv/lab',image,arg)
}
