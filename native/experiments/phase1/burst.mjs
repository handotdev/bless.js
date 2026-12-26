// The external lab is only needed for measurement. Replay every status
// (including transport failures and warmups) from the compact local receipt.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'
import { checkHost } from '../../../bench/peers/clock.mjs'
import { load, median } from './report.mjs'

const hash = bytes=>createHash('sha256').update(bytes).digest('hex')
const driver='843e3f0a3c0f6457ffcdebcdde43bd39531f40d24a107daa11b574a52bf9fb31'
const versions=data=>data.pins.live ? ['reference','ranges','live'] : ['reference','api','fixed']
const same = assert.deepEqual
const sha = /^[a-f0-9]{64}$/
const number = n=>n.toLocaleString('en-US')

// Compact runs of identical status codes within each load driver. The
// original order across drivers is irrelevant to counts and percentiles.
function compact(block,threads) {
  const buf=Buffer.from(block.vector,'base64')
  assert.equal(buf.toString('base64'),block.vector)
  assert.equal(buf.length%2,0)
  const runs=Array.from({length:threads},()=>[])
  for (let i=0;i<buf.length;i+=2) {
    const code=buf.readUInt16LE(i)
    const lane=runs[code>>11], status=code&2047
    assert(lane)
    if (lane.at(-1)?.[0]===status) lane.at(-1)[1]++
    else lane.push([status,1])
  }
  return {runs,valid:block.valid,serials:block.serials}
}

function capture(path) {
  const data=JSON.parse(gunzipSync(readFileSync(path),{maxOutputLength:24<<20}))
  data.source=hash(readFileSync(path))
  for (const wave of data.waves) wave.batches=wave.batches.map(b=>compact(b,1))
  for (const b of data.blocks) {
    b.warm=compact(b.warm,4)
    b.timed=compact(b.timed,4)
  }
  return data
}

export function validateBurst(data) {
  const ids=versions(data)
  const live=ids[2]==='live'
  const runOrder=i=>[0,1,2].map(j=>ids[(i+(i%6<3?j:2-j))%3])
  const published=JSON.parse(readFileSync(new URL('../../../examples/docs/public/benchmarks-stress-18.json',import.meta.url)))
  const original=published.servers.vessel
  same(data.plans,{'open-18':published.openingPattern.scheduleSha256,'stress-18':published.scheduleSha256})
  same([data.host.platform,data.host.arch,data.host.client,data.host.cpu],['darwin','arm64','v22.18.0','Apple M4 Pro'])
  assert.equal(data.lock,original.lockSha256)
  assert.equal(data.meter,'fe39485b15e53390882a202ff70a2e4e07a2750976339a0d47f552ad135aba62')
  assert.equal(data.binary,'7bc30ef77e903a8c55b5a37593066215598f18069d0f054d4b90db5011749470')
  const originalDriver='85e401fadb0e1becb399919706755eee8417b8bc1d446ecc26c298ea546f37c7'
  assert.ok(data.script===driver || (!live && data.script===originalDriver))
  assert.match(data.source,sha)
  const reference='sha512-yjtOs5KG0RaJD9UC8sRAQzlJKI2c2bruL+HicjRXe/eTNlvS2r/r0dukMENFihtfTBUiJ0Om/jX3JLVQtRs4mg=='
  same(data.pins,live ? {
    reference,
    ranges:'sha512-xyAYsARlSQ/QWfOLjhupnmSdHpYd7WMxcQJ61jhheB6f1QpzoMYpSy7xBeLh0Zo9ZPnTEn6+1vtFBs1wXAooUA==',
    live:'sha512-z3tB+3Cj0JNeHhNp1VLHyDJmVWbITNPWDuv5V4ba7/UMHfVYvwNwSIoOnYRiear6zpAK1x/f0bBvcpSxANv4FQ=='
  } : {
    reference,
    api:'sha512-l0ney6lC3MAkPw/BwznJ21EL2S8t/aLuKjAqrAhyZFvC9/AWNXluLQXmQhkANG3i++1M8K3cvuAs615OCGoiGw==',
    fixed:'sha512-Xebj1R/UnsqWNhYjUUUJ04LUov394qxBi7mVa+KoX7GAV4ZaaVMNiYAwj4Tqysz4+GIrKvhltCnoginaWU2x/w=='
  })
  same(data.changed,live?['src/runtime.mjs']:['bin/vessel-darwin-arm64','bin/vessel-linux-arm64','bin/vessel-linux-x64'])
  const current='7f93c2dc39b765e10fbe35b7c91c6d3ba8816b7d464a39a8db54161abeae6c48'
  const originalListener='a807a3d26da99b74c521381cb15484063aa5014500d880a05cde0042a3c400ac'
  const listeners=live?[originalListener,current,current]:[originalListener,
    '754aa14fc99ac4ec85999b751e0cde619992610266e394d5dcec624aadd8c625','403d4dd7f12cfae443ae7893a4df79796ad516592e0b66470fe6b893d240999a']
  for (const [i,id] of ids.entries()) {
    const build=data.builds[id]
    assert.equal(build.app,'b117cf1097aeba2cda5fe3e0b54774dc5aa4465abe96fb8015f8d69e6fd28c43')
    assert.equal(build.build,'f205b868cea5110f')
    assert.equal(build.listener,listeners[i])
    assert.equal(build.manifest,i===0?'df8077fed9f23b296bfecd926b9d5f4e8570ebdd6d4c1a01c677d1aa32df0dbd':
      '5c7ac8aa1ae2acd69fabf2d47ed095aea116c447587bb970a3ec7ade34a7cf6c')
  }
  assert.equal(data.clock.length,2)
  checkHost(data.clock)
  const pids=new Set(), serials=new Set()
  let at=data.clock[0].wall
  function time(row) {
    assert(row.at>=at && row.at<data.clock[1].wall && row.at-at<30000)
    at=row.at
  }
  function launch(pid) {
    assert(Number.isSafeInteger(pid) && pid>0 && !pids.has(pid))
    pids.add(pid)
  }
  const counts=Object.fromEntries(ids.map(id=>[id,{}]))
  function record(id,key,block,n,threads,fresh=false) {
    const group=counts[id][key]??={total:0,failed:0,affected:0,byCode:{},reusedFailures:0}
    let valid=0
    assert.equal(block.runs.length,threads)
    for (const lane of block.runs) {
      let attempted=0
      for (const [value,length] of lane) {
        assert(Number.isSafeInteger(length) && length>0 && Number.isInteger(value) && value>=0 && value<2048)
        const code=value&1023, reused=!!(value&1024)
        assert(code===200 || code===0 || (code>=400 && code<600))
        if (fresh) assert(!reused)
        if (code===200) valid+=length
        else {
          group.byCode[code]=(group.byCode[code]??0)+length
          if (reused) group.reusedFailures+=length
        }
        attempted+=length
      }
      assert.equal(attempted,n/threads)
    }
    assert.equal(valid,block.valid)
    assert.match(block.serials,sha)
    if (valid) {
      assert(!serials.has(block.serials))
      serials.add(block.serials)
    } else assert.equal(block.serials,hash(''))
    group.total+=n
    group.failed+=n-valid
    if (valid<n) group.affected++
    return valid
  }
  let wave=0, index=0
  for (const [i,run] of published.openingPattern.launches.entries()) for (const id of runOrder(i)) {
    const b=data.waves[wave++]
    same([b.round+1,b.slot+1,b.chunk,b.id,b.batches.length],[run.round,run.position,run.groupSize,id,8])
    time(b)
    launch(b.pid)
    let valid=0
    for (const [j,part] of b.batches.entries())
      valid+=record(id,j?'later':'open'+b.chunk,part,256,1,j===0)
    assert.equal(valid,b.fresh)
  }
  assert.equal(wave,data.waves.length)
  for (let round=0;round<20;round++) for (const id of runOrder(round)) {
    const pid=data.blocks[index].pid
    launch(pid)
    const order=published.levels.toSorted((a,b)=>original.blocks[a][round].slot-original.blocks[b][round].slot)
    let group
    for (const [slot,size] of order.entries()) for (const recovery of size===256?[false,true]:[false]) {
      const b=data.blocks[index++]
      const {before,after,complete,ms}=b
      const clients=recovery?32:size
      same([b.id,b.round,b.slot,b.clients,b.recovery,b.pid],[id,round,slot,clients,recovery,pid])
      time(b)
      const warm=record(id,'warm'+clients,b.warm,recovery?0:2048,4)
      const timed=record(id,recovery?'recovery':'timed'+clients,b.timed,recovery?2048:20480,4)
      assert.equal(b.fresh,warm+timed)
      assert.equal(complete.n,timed)
      assert(ms>0 && complete.min>0 && complete.min<=complete.p50 && complete.p50<=complete.p95 &&
        complete.p95<=complete.p99 && complete.p99<=complete.max && complete.max<=ms+0.01)
      for (const point of [before,after]) {
        const list=point.processes.map(row=>row[0]).sort()
        assert(list.includes(pid))
        assert.equal(list.length,id==='reference'?3:2)
        same(list,group??=list)
        assert.equal(point.cpuMs,point.processes.reduce((n,row)=>n+row[1],0))
        assert.equal(point.rssMiB,point.processes.reduce((n,row)=>n+row[2],0)/1048576)
      }
      same(b.costs,{stable:true,cpu:1000*(after.cpuMs-before.cpuMs)/timed,rss:Math.max(before.rssMiB,after.rssMiB)})
    }
  }
  assert.equal(index,data.blocks.length)
  assert.equal(pids.size,156)
  return counts
}

export function burstReport(data=load('burst/attempts'),archived=true) {
  const counts=validateBurst(data)
  const ids=versions(data)
  const live=ids[2]==='live'
  const labels=live?['alpha.18','Earlier preview','Updated preview']:['alpha.18','Before queue fix','After queue fix']
  if (archived && live) {
    assert.equal(data.source,'6fdbdc7d09daad74097f3377ce540f541673ecc2e28fc24b9850755013ebd609')
    assert.equal(hash(JSON.stringify(data)),'7c5fff419557b29d50ede9a1d2ae0b9f1b3e5f15f624182cafa453a5b7807d3d')
  } else if (archived) {
    assert.equal(data.source,'ab5da7aa2592a8132ec4bd134d51a63571a54093d51a71b41b02c32566faf6d9')
    assert.equal(hash(JSON.stringify(data)),'edcf95724ffa764f25884c0220249a1089fa6c4c4553410c5e3b6723664d1d66')
  }
  const lines=['# Fresh connections on the 101-route catalog','',
    ...(live?['These previews have identical Blood binaries and app builds. The only package file that changed is the [request handling code](../headers/README.md).','']:[]),
    'The [method and limits](README.md) explain the two experiments. Each cell below counts failed attempts / total attempts. The three builds ran in rotating order. The first experiment used 32 launches per build, the second 20. All clients used local HTTP/1.1 with identity encoding and no retries.','',
    '| Attempt group | '+labels.join(' | ')+' |','| --- | ---: | ---: | ---: |']
  for (const [key,name] of [
    ['open256','First wave, all 256 together'],['open32','First wave, eight groups of 32'],['later','Seven later waves of 256'],
    ...[32,64,128,256].flatMap(n=>[['warm'+n,'Warmup at '+n],['timed'+n,'Timed at '+n]]),
    ['recovery','32 fresh clients after 256']
  ]) {
    lines.push('| '+name+' | '+ids.map(id=>{
      const group=counts[id][key]
      return number(group.failed)+' / '+number(group.total)
    }).join(' | ')+' |')
  }
  lines.push('','| Build | Attempts | Failed | First waves with errors out of 16 | 256-client warmups with errors out of 20 |',
    '| --- | ---: | ---: | ---: | ---: |')
  for (const [i,id] of ids.entries()) {
    const groups=Object.values(counts[id])
    const sum=field=>groups.reduce((s,r)=>s+r[field],0)
    lines.push('| '+[labels[i],number(sum('total')),number(sum('failed')),counts[id].open256.affected,counts[id].warm256.affected].join(' | ')+' |')
    for (const row of groups) {
      assert.equal(row.failed,row.byCode[502]??0)
      assert.equal(row.reusedFailures,0)
    }
  }
  lines.push('','All observed failures were HTTP 502 on fresh connections. Each success passed the catalog content and UUID checks. The host wall and monotonic clocks differed by '+Math.abs(checkHost(data.clock))+' ms across the two experiments.','',
    '## Timed requests after warmup','',
    'These are medians of 20 blocks per configuration. Warmup failures are included above. Each cell shows completion p50 / p95 in ms / successful requests per second. A fast timed interval can follow an unsuccessful warmup.','',
    '| Clients | '+labels.join(' | ')+' |','| --- | ---: | ---: | ---: |')
  for (const n of [32,64,128,256]) {
    lines.push('| '+n+' | '+ids.map(id=>{
      const blocks=data.blocks.filter(b=>!b.recovery && b.id===id && b.clients===n)
      const med=f=>median(blocks.map(f))
      return [med(b=>b.complete.p50).toFixed(3),med(b=>b.complete.p95).toFixed(3),number(Math.round(med(b=>1000*b.timed.valid/b.ms)))].join(' / ')
    }).join(' | ')+' |')
  }
  return lines.join('\n')+'\n'
}

if (process.argv[1]===fileURLToPath(import.meta.url)) {
  const [mode,path]=process.argv.slice(2)
  if (!mode) process.stdout.write(burstReport())
  else if (mode==='--headers') process.stdout.write(burstReport(load('burst/live')))
  else {
    assert(['--capture','--inspect'].includes(mode) && path)
    const data=capture(path)
    const report=burstReport(data,mode==='--capture')
    if (mode==='--inspect') console.error('Raw and compact SHA-256',data.source,hash(JSON.stringify(data)))
    process.stdout.write(mode==='--capture'?gzipSync(JSON.stringify(data)+'\n',{level:9}):report)
  }
}
