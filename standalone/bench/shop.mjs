import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {cpSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {loadavg,tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {gunzipSync,gzipSync} from 'node:zlib'
import {root} from '../../bench/fixture.mjs'
import {round} from '../../bench/http.mjs'
import {order} from '../../bench/options.mjs'
import {processCost,spread} from '../../bench/report.mjs'
import {prepareMeter,identifyServer,snapshot,sha} from '../../bench/system.mjs'
import {machine} from './apps.mjs'
import {withServer} from './processes.mjs'
import {shopClients,shopColumns,shopStats} from './shop-traffic.mjs'

const read=file=>JSON.parse(readFileSync(file))
const arms=['node','blood','standalone','pool8']
const concurrency=[1,32]
const control=arm=>arm==='pool8'?'standalone':arm
const base=join(root,'standalone')
const local=process.platform+'-'+process.arch
function recompute(folder,run) {
  assert.equal(run.blocks.length,run.rounds*arms.length*concurrency.length)
  const rows=[]
  for(const c of concurrency)for(const arm of arms) {
    const group=run.blocks.filter(b=>b.clients===c && b.arm===arm)
    assert.deepEqual(group.map(b=>b.index),Array.from({length:run.rounds},(_,i)=>i))
    const ref=run.blocks.find(b=>b.clients===c)
    for(const b of group) {
      const file=join(folder,b.file)
      assert.equal(sha(file),b.sha256)
      const raw=JSON.parse(gunzipSync(readFileSync(file)))
      assert.equal(raw.length,run.samples)
      assert(raw.every(([start,,status,first,headers,end])=>status===200&&start>=0&&first>=0&&first<=headers&&headers<=end&&start+end<=b.ms+0.001))
      assert.deepEqual(shopStats(raw),b.stats)
      assert.deepEqual(b.stats.counts,ref.stats.counts)
      assert.deepEqual(b.stats.cache,ref.stats.cache)
      assert.deepEqual(b.cost,processCost(b))
      assert(b.cost.stable && b.cost.processes===(arm==='blood'?3:1))
      assert.equal(b.rate,round(raw.length*1000/b.ms))
    }
    rows.push({arm,clients:c,requests:run.samples*run.rounds,errors:0,
      rate:spread(group.map(b=>b.rate)),rssMiB:spread(group.map(b=>b.cost.rssMiB)),
      cpuUs:spread(group.map(b=>1000*b.cost.cpuMs/run.samples)),
      ...Object.fromEntries(['ttfb','completion'].map(k=>[k,Object.fromEntries(['p50','p95','p99'].map(q=>[q,spread(group.map(b=>b.stats[k][q]))]))]))})
  }
  return rows
}

async function block(server,arm,clients,count,warmup,index,work,folder) {
  const meter=()=>snapshot(server.pid,join(work,'meter'))
  const group=shopClients(server.port,control(arm),clients)
  async function run(n) {
    const start=performance.now()
    const results=await Promise.all(group.users.map(async(_,i)=>{
      const rows=[]
      for(let k=0;k<n/clients;k++)rows.push(await group.step(i,start))
      return rows
    }))
    const ms=round(performance.now()-start)
    return {ms,rows:results.flat()}
  }
  try {
    await group.init()
    await run(warmup)
    await group.verify()
    const before=meter(),started=new Date()
    const {ms,rows}=await run(count)
    const after=meter()
    await group.verify()
    const cost=processCost({before,after,ms})
    const file='samples/'+(index+1)+'-'+arm+'-'+clients+'.json.gz'
    writeFileSync(join(folder,file),gzipSync(JSON.stringify(rows)),{flag:'wx'})
    assert.equal(rows.length,count)
    return {started,index,arm,clients,ms,before,after,cost,loadAverage:loadavg(),rate:round(count*1000/ms),
      stats:shopStats(rows),file,sha256:sha(join(folder,file))}
  } finally {group.close()}
}

async function main() {
  const {values:v}=parseArgs({options:{label:{type:'string'},release:{type:'string',default:'final'},
    audit:{type:'string'},rounds:{type:'string',default:'8'},samples:{type:'string',default:'10240'}}})
  if (v.audit) {
    const folder=resolve(v.audit)
    const checked=recompute(folder,read(join(folder,'run.json')))
    assert.deepEqual(checked,read(join(folder,'summary.json')))
    console.log('Verified',checked.length,'shop comparisons')
    return
  }
  for(const name of [v.label,v.release])assert(name && /^[a-z0-9-]+$/.test(name))
  assert(Number.isInteger(+v.rounds) && +v.rounds>0 && +v.rounds<=30)
  assert(+v.samples%640===0 && +v.samples>=640 && +v.samples<=64000)
  const folder=join(base,'evidence/bench',v.label)
  mkdirSync(folder)
  mkdirSync(join(folder,'samples'))
  const work=mkdtempSync(join(process.platform==='darwin'?'/private/tmp':tmpdir(),'bless-shop-'))
  const project=join(work,'bless'),service=join(work,'service'),home=join(work,'home')
  mkdirSync(home);mkdirSync(service)
  const app=join(service,'record-shop')
  const packages=read(join(base,'artifacts/packages/manifest.json'))
  const info=read(join(base,'evidence/release-'+v.release+'/release.json'))
  const run={started:new Date(),command:process.argv.slice(2),host:machine({engines:arms.slice(0,3)}),release:v.release,
    framework:packages.framework.sha256,generator:packages.generator.sha256,rounds:+v.rounds,samples:+v.samples,
    warmup:640,arms,concurrency,columns:shopColumns,blocks:[],servers:[],passed:false}
  const save=()=>writeFileSync(join(folder,'run.json'),JSON.stringify(run,null,2)+'\n')
  save()
  try {
    assert.equal(info.framework,run.framework)
    const build=info.builds.find(b=>b.name==='record-shop'&&b.target===local)
    const env={PATH:process.env.PATH,HOME:home,LANG:'en_US.UTF-8',NODE_ENV:'production',npm_config_userconfig:'/dev/null'}
    const cli=join(project,'node_modules/blessjs/bin/bless.mjs')
    execFileSync(process.execPath,[join(root,'tools/create.mjs'),'--standalone',project,'--offline'],{cwd:root,env})
    for(const file of ['app','lib','public','tsconfig.json']) {
      rmSync(join(project,file),{recursive:true,force:true})
      cpSync(join(root,'examples/shop',file),join(project,file),{recursive:true})
    }
    const compile=(...args)=>execFileSync(process.execPath,[cli,'build',...args],{cwd:project,env,timeout:120000})
    // Match the release project name before checking byte-for-byte equality.
    const pkg=read(join(project,'package.json'))
    pkg.name='record-shop'
    writeFileSync(join(project,'package.json'),JSON.stringify(pkg,null,2)+'\n')
    compile('--standalone')
    cpSync(join(base,'artifacts',v.release,local,'record-shop'),app)
    run.executable=sha(app)
    assert.equal(run.executable,build.sha256)
    assert.equal(run.executable,sha(join(project,'dist/record-shop')))
    compile()
    run.manifest=sha(join(project,'.bless/build/manifest.json'))
    run.host.meter=prepareMeter(join(work,'meter'))
    save()
    for(let index=0;index<run.rounds;index++)for(const arm of order(arms,index)) {
      const config={database:join(work,arm+'-'+index+'.sqlite'),cli,executable:'record-shop',
        ...(arm==='pool8'?{workers:8}:{})}
      await withServer(work,control(arm),config,async server=>{
        const roles=identifyServer(server,join(work,'meter'))
        run.servers.push({index,arm,roles,port:server.port,readyMs:server.readyMs})
        for (const c of order(concurrency,index)) {
          const b=await block(server,arm,c,run.samples,run.warmup,index,work,folder)
          run.blocks.push(b)
          console.log(index+1,arm,'clients',c,b.rate,'ok/s',b.stats.completion.p95,'ms p95')
          save()
        }
      })
    }
    const summary=recompute(folder,run)
    writeFileSync(join(folder,'summary.json'),JSON.stringify(summary,null,2)+'\n')
    run.passed=true
  } catch(error) {
    run.failure=error.message.replaceAll(work,'<work>').slice(0,550)
    throw error
  } finally {
    run.ended=new Date()
    save()
    rmSync(work,{recursive:true,force:true})
  }
}
await main()
