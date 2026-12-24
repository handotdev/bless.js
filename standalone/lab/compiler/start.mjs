// Where does the normal adapter spend time before it accepts HTTP?
// Insert one timer around the original file pinning operation, in private
// package copies. Keep the source, release archives and main trials intact.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {randomUUID,createHash} from 'node:crypto'
import {join} from 'node:path'
import {mkdirSync,mkdtempSync,readFileSync,readdirSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {digest,json,root} from '../../../tests/support.mjs'
import {validateHTML} from '../../../bench/http.mjs'
import {spread} from '../../../bench/report.mjs'
import {prepareRelease,installedCli} from '../../bench/refresh-input.mjs'
import {prepare,artifact} from '../../bench/apps.mjs'
import {configFrom} from '../../bench/config.mjs'
import {withServer} from '../../bench/processes.mjs'

const bench=join(root,'standalone/evidence/bench')
const hostSource='packages/blessjs/src/serve.mjs'
const now=()=>new Date().toISOString()
const rounds=6
const order=i=>i%2===0?['node','blood']:['blood','node']
function insert(){
  const file=join(root,hostSource)
  const code=readFileSync(file,'utf8')
  const original='      pinBuild(metadata,directory)'
  assert.equal(code.split(original).length,2)
  return code.replace(original,`      const tPin=performance.now()
${original}
      const timePin=performance.now()-tPin
      writeFileSync(join(run,'pin.json'),JSON.stringify({timePin,pid:process.pid}))`)
}
function inputs(){
  const files=[hostSource,'packages/blessjs/src/manifest.mjs','standalone/lab/compiler/start.mjs',
    'standalone/bench/processes.mjs','standalone/bench/refresh-input.mjs','bench/http.mjs']
  return {files:Object.fromEntries(files.map(f=>[f,digest(join(root,f))])),
    timer:createHash('sha256').update(insert()).digest('hex')}
}
const original=pages=>json(join(bench,pages===100?'release-primary':'release-scale','run.json'))
async function collect(label){
  const dir=join(bench,label)
  mkdirSync(dir)
  const data={label,started:now(),drivers:inputs(),rounds,arch:process.arch,release:process.version,
    platform:process.platform,applications:[],passed:false}
  const save=()=>writeFileSync(join(dir,'run.json'),JSON.stringify(data,null,2)+'\n')
  try{
    for(const pages of [100,1000]){
      const tmp=mkdtempSync(join(root,'.work/profile-start-'))
      const {work,installed}=prepareRelease(tmp)
      const app=join(work,'bless'),cli=installedCli(work)
      const config=configFrom(['--pages='+pages,'--only=build'])
      const source=original(pages)
      assert.equal(installed.archive,source.installed.archive)
      assert.deepEqual(prepare(app,'bless',config),source.fixtures.bless)
      const report={pages,archive:installed.archive,rows:[]}
      data.applications.push(report)
      execFileSync(process.execPath,[cli,'build'],{cwd:app,timeout:120000,
        env:{PATH:process.env.PATH,HOME:join(work,'home'),NODE_ENV:'production',LANG:'en_US.UTF-8'}})
      const product=report.build=artifact(app,'bless')
      assert.deepEqual(product,source.artifacts.bless)
      const server=join(work,'../node_modules/blessjs/src/serve.mjs')
      assert.equal(digest(server),data.drivers.files[hostSource])
      writeFileSync(server,insert())
      assert.equal(digest(server),data.drivers.timer)
      const dist=join(app,'.bless')
      const find=()=>readdirSync(dist).filter(s=>s.startsWith('run-'))
      for(let i=0;i<rounds;i++)for(const arm of order(i)){
        assert.equal(find().length,0)
        await withServer(work,arm,config,async s=>{
          const slug='p-'+randomUUID()
          const r=await fetch(s.url+'/records/'+slug,{headers:{'accept-encoding':'identity'},signal:AbortSignal.timeout(15000)})
          assert.equal(r.status,200)
          assert.equal(r.headers.get('x-bless-engine'),arm)
          const serial=validateHTML(await r.text(),slug)
          assert.equal(find().length,1)
          const run=join(dist,find()[0])
          const {timePin,pid}=json(join(run,'pin.json'))
          assert.equal(pid,s.pid)
          const link=join(run,'build')
          const rows=readdirSync(link,{recursive:true,withFileTypes:true})
          const files=rows.filter(r=>r.isFile()).length
          const dirs=rows.filter(r=>r.isDirectory()).length
          const ino=where=>statSync(join(where,'build/manifest.json'),{bigint:true}).ino
          report.rows.push({i,arm,serial,slug,files,dirs,hardlink:ino(run)===ino(dist),
            pid,command:s.argv,ready:s.readyMs,timePin})
          console.log(pages,arm,i+1,files,'files',Math.round(timePin),'of',Math.round(s.readyMs),'ms')
          save()
        })
        assert.equal(find().length,0)
      }
      rmSync(tmp,{recursive:true,force:true})
    }
    data.passed=true
  }catch(e){data.failure=e.stack.replaceAll(root,'.').slice(0,1400);throw e}
  finally{data.finished=now();save()}
}
export function verify(data){
  assert(data.passed && data.finished>data.started)
  assert.deepEqual(data.drivers,inputs())
  assert.equal(data.rounds,rounds)
  assert.deepEqual(data.applications.map(a=>a.pages),[100,1000])
  const table=[],ids=new Set()
  for(const {pages,rows,build,archive} of data.applications){
    const ref=original(pages)
    assert.equal(archive,ref.installed.archive)
    assert.deepEqual(build,ref.artifacts.bless)
    assert.deepEqual(rows.map(r=>[r.arm,r.i]),Array.from({length:rounds},(_,i)=>order(i).map(a=>[a,i])).flat())
    for(const row of rows){
      assert(row.files>pages && row.files===rows[0].files && row.dirs===rows[0].dirs)
      assert(row.hardlink && row.timePin>0 && row.timePin<row.ready)
      assert(row.command.includes(row.arm) && row.command.includes('127.0.0.1'))
      for(const id of [row.slug,row.serial]){
        assert.match(id,/^(?:p-)?[a-f0-9-]{36}$/)
        assert(!ids.has(id));ids.add(id)
      }
    }
    for(const arm of order(0)){
      const select=fn=>spread(rows.filter(r=>r.arm===arm).map(fn))
      table.push({pages,arm,files:rows[0].files,dirs:rows[0].dirs,pin:select(r=>r.timePin),ready:select(r=>r.ready),
        fraction:select(r=>r.timePin/r.ready)})
    }
  }
  return table
}
if(process.argv[1]===import.meta.filename){
  const [label,mode]=process.argv.slice(2)
  assert.match(label,/^[a-z0-9-]+$/)
  assert(!mode||mode==='--check')
  if(!mode)await collect(label)
  const table=verify(json(join(bench,label,'run.json')))
  for(const {pages,arm,files,pin,ready,fraction} of table)
    console.log(pages,arm,files,'files',pin.median,'ms pinned,',ready.median,'ms ready, share',fraction.median)
}
