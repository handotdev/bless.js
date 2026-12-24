// The CLI audits every private response in a local run. The checkout test
// can reproduce the tables from the smaller, retained block records.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import {round,stats} from '../../bench/http.mjs'
import {order} from '../../bench/options.mjs'
import {processCost,spread} from '../../bench/report.mjs'
import {shopStats} from '../bench/shop-traffic.mjs'
import {utilization} from '../frameworks/collect.mjs'
import {lock,meta} from '../frameworks/setup.mjs'
import {atomic,image,platform,toolchain} from '../frameworks/linux-inputs.mjs'
import {command,storeSources} from './store-linux.mjs'
import {columns,plan} from '../frameworks/store-traffic.mjs'
import {checkAdaptation,framework,key,orderOfArms} from '../frameworks/storefront.mjs'
import {verifyProgram} from '../frameworks/trials.mjs'
import {digest,files,hash,json,label,print,replay,root} from '../vessel/shared.mjs'
import {evidence,releasePath} from './release.mjs'

const arms=[...orderOfArms,'vessel8']
const workers={vessel:1,vessel8:8}
const clients=[1,32]
const sources=[
  ...['browser','http','fixture','system','report','audit','options'].map(n=>'bench/'+n+'.mjs'),
  'bench/meter.c',...files(join(root,'bench/shared')).map(f=>'bench/shared/'+f),
  ...['trials','compare','shop-traffic'].map(n=>'standalone/bench/'+n+'.mjs'),
  ...['setup','vessel','collect','fixture','server','projects','test-app','router-node','storefront',
    'store-traffic','store-browser'].map(n=>'standalone/frameworks/'+n+'.mjs'),
  ...['create','apps','pack','shared'].map(n=>'standalone/vessel/'+n+'.mjs'),
  'standalone/production/store-benchmark.mjs'
].sort()

function checkInputs(r,dir,archived){
  const release=json(releasePath)
  assert.equal(r.version,release.version)
  assert.equal(r.manifest,release.manifest)
  assert(['darwin-arm64','linux-arm64'].includes(r.target))
  assert.equal(digest(join(evidence,'apps.json')),release.builds)
  const app=json(join(evidence,'apps.json')).apps['record-shop']
  assert.equal(r.inputs,app.source.sha256)
  assert.equal(r.binary,app.outputs[r.target].sha256)
  const {os,arch,sdk}=r.machine
  assert.equal(os+'-'+arch,r.target)
  assert.equal(sdk.version,'26.15.1')
  assert.deepEqual(Object.keys(r.controls),arms.filter(framework))
  for(const [id,c] of Object.entries(r.controls)){
    assert.equal(c.id,id)
    checkAdaptation(c,dir,app.source)
    const m=meta(framework(id))
    assert.deepEqual(c.versions,{...m.dependencies,...m.devDependencies})
    assert.equal(c.build.script,m.scripts.build)
  }
  if(r.target==='linux-arm64')return checkLinux(r,app)
  // The original Mac studies predate the common request loop. Match the
  // exact old driver or require both files that implement the new one.
  const driver='standalone/production/store-benchmark.mjs'
  const measured='standalone/production/evidence/history/store-benchmark-release-02.mjs.txt'
  const original=r.source[driver]===digest(join(root,measured))
  const required=original?sources:[...sources,'standalone/production/store-requests.mjs'].sort()
  assert.deepEqual(Object.keys(r.source).sort(),required)
  const source={...r.source}
  if(original){
    source[measured]=source[driver]
    delete source[driver]
  }
  // A packaged study also pins the wrapper, so later starter changes
  // do not invalidate a retained run. Local runs use the current wrapper.
  if(archived){
    const wrapper='standalone/vessel/create.mjs'
    source['standalone/production/evidence/history/create-release-02.mjs.txt']=source[wrapper]
    delete source[wrapper]
  }
  replay(source)
  assert.equal(sdk.hash,'61736b6519adcc3142aba5a7cffe0763cd750f96b58a27ea4c95f109d9fe6515')
  assert.equal(sdk.node,'7bc30ef77e903a8c55b5a37593066215598f18069d0f054d4b90db5011749470')
  for(const b of r.blocks){
    for(const snap of [b.before,b.after]){
      const [[pid,cpuMs,residentBytes,fds]]=snap.processes
      assert(Number.isSafeInteger(pid)&&pid>0&&cpuMs>=0&&residentBytes>0)
      assert.equal(snap.cpuMs,round(cpuMs))
      assert.equal(snap.rssMiB,round(residentBytes/1048576))
      assert.equal(snap.fds,fds<0?null:fds)
    }
  }
  assert.match(r.chrome,/^\d+\./)
  assert.deepEqual(Object.keys(r.browser),arms)
  const {style,tracks}=r.browser.vessel
  assert.match(style.body,/DM Sans/)
  assert.match(style.title,/Bricolage/)
  assert(style.image>0&&style.grid==='grid'&&style.encoding==='UTF-8'&&tracks.length>=4)
  for(const [id,flow] of Object.entries(r.browser)){
    assert.deepEqual(flow,{originCheck:{ip:framework(id)==='next'?400:200,same:200,other:400},
      documents:['/?q=Blue','/saved','/saved'],guestDocs:['/saved','/?q=Paper%20Moon','/saved'],
      initial:['blue-hour'],privateList:['blue-hour'],guest:[],other:['paper-moon'],
      style,tracks,bad:[],errors:[],posts:2},id)
  }
}

function checkLinux(r,app){
  assert.match(r.docker,/^linux\/(aarch64|arm64) /)
  assert.equal(r.platform,platform)
  assert.equal(r.image,image)
  assert.deepEqual(r.command,command('<input>'))
  assert.deepEqual(r.toolchain,toolchain)
  assert.deepEqual({source:r.source,adapted:r.adapted},storeSources())
  const {identity,config,machine,binary}=r
  const pack=json(join(import.meta.dirname,'packages/manifest.json'))
  assert.equal(identity.generator,pack.generator.sha256)
  assert.equal(identity.archive,pack.framework.sha256)
  assert.equal(identity.host,pack.hosts[r.target].sha256)
  assert.deepEqual(identity.atomic,atomic)
  assert.equal(identity.blobs,268)
  assert.equal(identity.keys,'72c49303fb7eb7aa2c075f9dbf5d344860aa76e1051476ef599fe153e7c4b9df')
  assert.equal(identity.locks.vessel,'4e44121e3b19f654c0925efc2cdd2369121d9b0d6805b4e1fd380518dfe0ba07')
  for(const id of ['next','router','start'])assert.equal(identity.locks[id],digest(lock(id)))
  assert.deepEqual(Object.keys(identity.included).sort(),[
    'bench/http.mjs','bench/fixture.mjs','bench/options.mjs','bench/report.mjs','bench/bless/tsconfig.json',
    ...['tsconfig.json','next.config.mjs','package.json'].map(f=>'bench/next/'+f),
    ...files(join(root,'bench/shared')).map(f=>'bench/shared/'+f),
    ...['fixture','linux-worker','router-node'].map(f=>'standalone/frameworks/'+f+'.mjs')].sort())
  replay(identity.included)
  assert.equal(hash(print({identity,config,toolchain,source:app.source,binary})),r.request)
  assert.equal(machine.driver,'v'+toolchain.version)
  assert.equal(machine.sdk.hash,toolchain.sha256)
  assert.equal(machine.sdk.node,'62ef2e996f2243b00e542354359321a1fad6325906847ae49f6df1db3c2b5f5b')
  assert.equal(machine.uid,65532)
  assert.deepEqual(machine.network,['lo'])
  assert(machine.clk>=100&&machine.page>=4096)
  assert.deepEqual(r.checks,Object.fromEntries(arms.map(id=>[id,{sessions:2,steps:20}])))
  assert(!('chrome' in r||'browser' in r))
  for(const b of r.blocks){
    for(const snap of [b.before,b.after]){
      const [[pid,user,system,start,pages,exe]]=snap.processes
      assert(pid>0&&start>0&&pages>0&&user>=0&&system>=0)
      assert.equal(exe,workers[b.id]?'record-shop':'node')
      assert.equal(snap.cpuMs,(user+system)*1000/machine.clk)
      assert.equal(snap.rssMiB,pages*machine.page/1048576)
    }
    assert.equal(b.before.processes[0][3],b.after.processes[0][3])
  }
}

function checkRows(b,config,dir){
  const raw=readFileSync(join(dir,b.file))
  assert.equal(hash(raw),b.sample)
  const rows=JSON.parse(gunzipSync(raw))
  assert.equal(rows.length,config.samples)
  assert.deepEqual(shopStats(rows),b.traffic)
  assert.deepEqual(stats(rows.map(r=>r[6])),b.bytes)
  const count=config.samples/b.clients
  for(let lane=0;lane<b.clients;lane++){
    let previous=0
    for(let k=0;k<count;k++){
      const row=rows[lane*count+k]
      assert.equal(row.length,columns.length)
      const [at,kind,status,ttfb,headers,total,size,cache,reuse,customer,step,slug,visible]=row
      assert(at>=0&&at>=previous-.001&&at+total<=b.ms+.001)
      previous=at+total
      assert(ttfb>0&&ttfb<=headers&&headers<=total&&Number.isSafeInteger(size)&&size>0)
      assert.equal(status,200)
      assert.equal(reuse,true)
      assert.equal(customer,lane)
      assert.equal(step,config.warmup/b.clients+k)
      const op=plan(lane,step)
      assert.equal(kind,op.kind)
      assert.equal(slug,op.item.slug)
      assert.deepEqual(visible,op.visible)
      const header=op.url==='/api/records'?'none':kind==='saved'?'fresh':'bypass'
      assert.equal(cache,framework(b.id)?null:header)
    }
  }
  return rows
}

function checkBlock(b,config){
  const n=config.samples,t=n/10
  assert.equal(b.file,['samples',b.index,b.id,b.clients].join('-')+'.json.gz')
  assert.match(b.sample,/^[0-9a-f]{64}$/)
  assert.equal(b.traffic.count,n)
  assert.equal(b.traffic.reused,n)
  assert.deepEqual(b.traffic.counts,{search:t,detail:t*2,list:t*2,add:t,saved:t*2,catalog:t,remove:t})
  assert.deepEqual(b.traffic.cache,framework(b.id)?{none:n}:{bypass:4*t,none:4*t,fresh:2*t})
  assert(b.ms>0&&b.rate>0)
  assert.equal(b.rate,round(1000*n/b.ms))
  assert.equal(b.busy,utilization(b.begin,b.end))
  assert.equal(b.before.processes.length,1)
  assert.equal(b.after.processes.length,1)
  assert.deepEqual(b.cost,processCost(b))
  assert(b.cost.stable&&b.cost.processes===1&&b.cost.cpuMs>0&&b.cost.rssMiB>0)
  const {ttfb,completion}=b.traffic
  for(const distribution of [ttfb,completion,b.bytes]){
    const {min,p50,p95,p99,max}=distribution
    assert.equal(distribution.n,n)
    assert(min>0&&min<=p50&&p50<=p95&&p95<=p99&&p99<=max)
    assert.equal(distribution.weakP95,n<200)
    assert.equal(distribution.weakP99,n<1000)
  }
  for(const p of ['min','p50','p95','p99','max'])assert(ttfb[p]<=completion[p]&&completion[p]<=b.ms)
}

export function auditStore(r,dir,{raw=false,archived=false,onRows}={}){
  label(r.tag)
  assert.equal(r.passed,true)
  assert(['study','test'].includes(r.mode))
  const rounds=r.mode==='study'?14:1,samples=r.mode==='study'?10240:640
  assert.deepEqual(r.config,{arms,clients,rounds,samples,warmup:640})
  checkInputs(r,dir,archived)
  assert.equal(r.servers.length,rounds*arms.length)
  assert.equal(r.blocks.length,clients.length*r.servers.length)
  assert(r.started<r.warmed&&r.warmed<r.ended)
  let last=r.warmed,server=0,block=0
  for(let index=0;index<rounds;index++){
    for(const id of order(arms,index)){
      const s=r.servers[server++]
      assert.deepEqual([s.index,s.id,s.sessions],[index,id,33])
      assert(s.ready>0)
      verifyProgram({id:key(id),workers:workers[id],exe:'record-shop'},s.argv)
      let pid
      for(const n of order(clients,index)){
        const b=r.blocks[block++]
        assert.deepEqual([b.index,b.id,b.clients],[index,id,n])
        assert(last<=b.begin.at&&b.begin.at<b.end.at&&b.end.at<=r.ended)
        last=b.end.at
        checkBlock(b,r.config)
        pid??=b.before.processes[0][0]
        assert(pid>0&&b.before.processes[0][0]===pid)
        if(raw){
        const rows=checkRows(b,r.config,dir)
        onRows?.(b,rows)
      }
      }
    }
  }
  assert.equal(new Set(r.blocks.map(b=>b.sample)).size,block)
  const rows=[]
  for(const n of clients){
    const group=id=>r.blocks.filter(b=>b.clients===n&&b.id===id)
    const reference=group('vessel')
    for(const id of arms){
      const blocks=group(id)
      const median=fn=>spread(blocks.map(fn)).median
      const full=b=>b.traffic.completion
      rows.push({clients:n,id,rate:median(b=>b.rate),p50:median(b=>full(b).p50),
        p95:median(b=>full(b).p95),p99:median(b=>full(b).p99),ttfbP95:median(b=>b.traffic.ttfb.p95),
        cpuUs:median(b=>b.cost.cpuMs*1000/samples),rssMiB:median(b=>b.cost.rssMiB),
        vesselRatio:median(b=>reference[b.index].rate/b.rate),
        vesselWins:blocks.filter(b=>reference[b.index].rate>b.rate).length,
        vesselP95Wins:blocks.filter(b=>full(reference[b.index]).p95<full(b).p95).length})
    }
  }
  return {tag:r.tag,version:r.version,rounds,blocks:block,timed:block*samples,writes:block*samples/5,rows}
}

if(process.argv[1]===import.meta.filename){
  const tag=label(process.argv[2])
  const dir=join(root,'.work/p0/stores',tag)
  const run=json(join(dir,'run.json'))
  assert.equal(run.tag,tag)
  process.stdout.write(print(auditStore(run,dir,{raw:true})))
}
