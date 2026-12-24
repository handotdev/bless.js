// Instrument a private unpacked copy of the exact framework tarball.
// The instrumented compiler must reproduce the original release binaries.
// No instrumentation is added to the application or shipped to developers.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {join,relative} from 'node:path'
import {digest,json,root} from '../../../tests/support.mjs'
import {prepareRelease,installedCli} from '../../bench/refresh-input.mjs'
import {prepare,artifact} from '../../bench/apps.mjs'
import {configFrom} from '../../bench/config.mjs'

const folder=join(root,'standalone/evidence/bench')
const now=()=>new Date().toISOString()
const hash=data=>createHash('sha256').update(data).digest('hex')
const source=file=>readFileSync(file,'utf8')
const probe=String.raw`
const trace=globalThis.__buildTrace??={
  marks:{},localImport:0,externalImport:0,bootstrapImport:0,calls:0,recursive:0,native:0,
  inflight:0,peak:0,load:0,readMs:0,inspectMs:0,resolveWaitMs:0
}
const stamp=k=>trace.marks[k]=performance.now()
`
export function metered(file,input){
  let code=input
  function inject(before,after){
    assert.equal(code.split(before).length,2,file+' '+before)
    code=code.replace(before,()=>after)
  }
  if(file==='package.mjs'){
    inject('const app = await bundle(root,manifest)',`stamp('ordinary')
      const app = await bundle(root,manifest)
      stamp('linked')`)
    inject('const file = assemble(template,tmp,payload,mac)',`stamp('payload')
      const file = assemble(template,tmp,payload,mac)
      stamp('signed')`)
    inject('return () => {',`stamp('report')
      return () => {`)
    inject('return result\n  } finally',`stamp('done')
    console.log('BLESS_PROFILE '+JSON.stringify(trace))
    return result
  } finally`)
    inject('const mac = target ===',`stamp('start')
  const mac = target ===`)
  }else{
    assert.equal(file,'bundle.mjs')
    inject('result = await esbuild.build({',`stamp('linkStart')
    result = await esbuild.build({`)
    inject('const output = result.metafile',`stamp('linkEnd')
  const output = result.metafile`)
    inject('const notices = packageNotices(',`stamp('notices')
  const notices = packageNotices(`)
    inject('if (args.pluginData === resolving) return',`trace.calls++
      if (args.pluginData === resolving) {trace.recursive++;return}`)
    inject('const result = await build.resolve(specifier,{',`
      if(args.importer.endsWith(entry))trace.bootstrapImport++
      else if(specifier.startsWith('.'))trace.localImport++
      else trace.externalImport++
      trace.native++
      trace.peak=Math.max(trace.peak,++trace.inflight)
      const call=performance.now()
      const result = await build.resolve(specifier,{`)
    inject('if (result.errors.length)',`trace.resolveWaitMs+=performance.now()-call
      trace.inflight--
      if (result.errors.length)`)
    inject("const contents = readFileSync(path,'utf8')",`trace.load++
      const start=performance.now()
      const contents = readFileSync(path,'utf8')
      const loaded=performance.now()
      trace.readMs+=loaded-start`)
    inject('const loader = extname(path)',`trace.inspectMs+=performance.now()-loaded
      const loader = extname(path)`)
  }
  return probe+code
}
function instrumentation(){
  return Object.fromEntries(['package.mjs','bundle.mjs'].map(file=>{
    const original=source(join(root,'packages/blessjs/src/standalone',file))
    const code=metered(file,original)
    return [file,{original:hash(original),instrumented:hash(code)}]
  }))
}
export function release(pages){
  const label=pages===100?'release-primary':'release-scale'
  const run=json(join(folder,label,'run.json'))
  assert.equal(run.config.pages,pages)
  assert.equal(run.status,'checked')
  assert.equal(run.artifacts.standalone.executable.sha256,digest(join(root,run.savedExecutable)))
  return {label,archive:run.installed.archive,app:run.artifacts.standalone.executable.sha256,
    fixture:run.fixtures.standalone,browser:run.artifacts.standalone.browser}
}
function collect(label){
  const out=join(folder,label)
  mkdirSync(out)
  const row={label,started:now(),input:digest(import.meta.filename),files:instrumentation(),
    platform:process.platform,arch:process.arch,node:process.version,applications:[],passed:false}
  try{
    for(const pages of [100,1000]){
      const temp=mkdtempSync(join(root,'.work/profile-compiler-'))
      const {work,installed}=prepareRelease(temp)
      const ref=release(pages)
      assert.equal(installed.archive,ref.archive)
      const script=installedCli(work),project=join(work,'standalone')
      const history={pages,reference:ref,builds:[]}
      row.applications.push(history)
      for(const [file,expected] of Object.entries(row.files)){
        const path=join(work,'../node_modules/blessjs/src/standalone',file)
        assert.equal(digest(path),expected.original)
        writeFileSync(path,metered(file,source(path)))
        assert.equal(digest(path),expected.instrumented)
      }
      const config=configFrom(['--pages='+pages,'--only=build','--engines=node,blood,standalone'])
      assert.deepEqual(prepare(project,'standalone',config),ref.fixture)
      for(const phase of ['clean','repeat']){
        const start=performance.now()
        const text=execFileSync(process.execPath,[script,'build','--standalone'],{
          cwd:project,timeout:180000,encoding:'utf8',
          env:{PATH:process.env.PATH,LANG:'en_US.UTF-8',HOME:join(work,'home'),NODE_ENV:'production'}
        })
        const elapsed=performance.now()-start
        const profile=JSON.parse(text.match(/^BLESS_PROFILE (.+)$/m)[1])
        const info=artifact(project,'standalone')
        assert.equal(info.executable.sha256,ref.app)
        assert.deepEqual(info.browser,ref.browser)
        history.builds.push({phase,elapsed,profile,executable:info.executable.sha256,
          command:['node',relative(root,script),'build','--standalone']})
        console.log(pages,phase,'ms',Math.round(elapsed),JSON.stringify(profile))
      }
      rmSync(temp,{force:true,recursive:true})
    }
    row.passed=true
  }catch(e){row.failure=e.stack.replaceAll(root,'.').slice(0,800);throw e}
  finally{row.finished=now();writeFileSync(join(out,'run.json'),JSON.stringify(row,null,2)+'\n')}
}
export function verify(data){
  assert(data.passed && data.finished>data.started)
  assert.equal(data.input,digest(import.meta.filename))
  assert.deepEqual(data.files,instrumentation())
  assert.deepEqual(data.applications.map(a=>a.pages),[100,1000])
  const table=[]
  for(const {pages,reference,builds} of data.applications){
    assert.deepEqual(reference,release(pages))
    assert.deepEqual(builds.map(b=>b.phase),['clean','repeat'])
    for(const {phase,elapsed,profile:p,executable} of builds){
      assert.equal(executable,reference.app)
      assert.equal(p.inflight,0)
      assert.equal(p.native,p.bootstrapImport+p.localImport+p.externalImport)
      assert(p.load>=pages && p.peak>0)
      const m=p.marks
      const points=[m.start,m.ordinary,m.linkStart,m.linkEnd,m.notices,m.linked,m.payload,m.signed,m.report,m.done]
      assert(points.every((n,i)=>Number.isFinite(n)&&(!i||n>=points[i-1])))
      assert(elapsed>m.done-m.start)
      table.push({pages,phase,ms:Math.round(elapsed),ordinary:Math.round(m.ordinary-m.start),
        link:Math.round(m.linkEnd-m.linkStart),load:Math.round(p.readMs+p.inspectMs),
        resolve:p.native,concurrent:p.peak,pack:Math.round(m.signed-m.linked)})
    }
  }
  return table
}
if(process.argv[1]===import.meta.filename){
  const [label,mode]=process.argv.slice(2)
  assert.match(label,/^[a-z0-9-]+$/)
  assert(!mode||mode==='--check')
  if(!mode)collect(label)
  console.table(verify(json(join(folder,label,'run.json'))))
}
