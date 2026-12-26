// Historical benchmark reader. No package builds, servers or network required.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { gunzipSync } from 'node:zlib'
import { checkHost } from '../../../bench/peers/clock.mjs'

const ids = ['reference','blood','node','standalone']
const processes = {reference:3,blood:2,node:1,standalone:1,archive:2}
const hash = bytes => createHash('sha256').update(bytes).digest('hex')
const sha = /^[0-9a-f]{64}$/
const titles = ['alpha.18','Phase 1','Direct Node','Standalone']
const sdk = 'sha512-+IkT9siY/o8s/XLu/2awQQBl/PPJQ9dyoogjBqMA/HBOHM7x+VXgAHVAT/p4l8Usd73Wraxe315c3zJPk+el4w=='
const control = 'sha512-yjtOs5KG0RaJD9UC8sRAQzlJKI2c2bruL+HicjRXe/eTNlvS2r/r0dukMENFihtfTBUiJ0Om/jX3JLVQtRs4mg=='
const upstream = {
  'darwin-arm64':'a807a3d26da99b74c521381cb15484063aa5014500d880a05cde0042a3c400ac',
  'linux-arm64':'b56c1878da757a71980ed2c9047085f970aa76fda442e3b4a62cdd73573b31e9'
}
const image = 'node:22.24.0-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e'
const listeners = {
  'darwin-arm64':'d2a2c871b4505595cf0e96a3c7f59ec06a986622668e248d9c34bcf681257c56',
  'linux-arm64':'d68412e9ef7606d7500ee55cf7d951250880e3ba9b8545dabc6b6fdbb1c5588a'
}
// The initial release and the follow-up have different native binaries,
// SDKs, site content and drivers. Each study verifies only its own inputs.
const studies = {
  initial:{
    sdk, listeners, home:44901, standalone:39889, report:369809,
    revision:'0ba35cf4ea49ba7e2958b88280de0e41efd9696d',
    driver:'a3cc536758d07805915445cdecd3dc0f8ce21ff0c5d52f985062139eb7c69554'
  },
  archive:{
    sdk:'sha512-n07hJ8uXQueJcBkL+Sy9dljQPTNoPo3i5zLZZ7ECD3M+2LLaxDmqNFvSFpnqu8V+xyt/IHccVzb82kGas1nTLQ==',
    listeners:{
      'darwin-arm64':'d91cb36de8cd99540969521ec1348b82d60bb1c14b588b50bd31f28345c65f11',
      'linux-arm64':'477aee5f075132b8328ac954a1aa87bba1a452304d11a7073f3a292cc93d7c3e'
    },
    home:46383, standalone:41368, report:664904,
    revision:'da2db80f27840c2d45165509adbf86a1e51ad804',
    driver:'deb52e0972727a779bed08c320000d375b81f8ed1df2648790d2bf5e9c5966f0'
  }
}

studies.reads = {
  ...studies.archive,
  build:'94785592c814f133',siteBuild:'fe0f3ef6d4f41dd8',
  listeners:{
    'darwin-arm64':'754aa14fc99ac4ec85999b751e0cde619992610266e394d5dcec624aadd8c625',
    'linux-arm64':'d85d592afbee0e81f5bb103a73d916f8e8020dfbd9cf401e1240cc3831bdf432'
  },
  sdk:'sha512-InFyCjLpGxC42pUksAezKR7kASqHcIeUe89yctK1ObxacpEAPAF9Zsx8EQsT0zXYfK7A2ciys9B+IwLrA4eUxQ==',
  revision:'c16a1cd98545c2d1d6a2fd3c9032f94c5148b8e8',
  driver:'d9da603d1e2e0a342607f0caae7e5eaff5b417fd0f7488bdcd050c6d95ab8f1f'
}

studies.gzip = {
  ...studies.reads,
  sdk:'sha512-pLZJI2vgqFthrlrOB6R/HeT/moysgi5JP+aSQME5b3cCcEsksVt2DAJbOuvr1QV+obOTkZONnCr0UWcJDe8KgQ==',
  build:'5b7c424fd0e39c8a',siteBuild:'fe0f3ef6d4f41dd8',
  revision:'ae08596ca24194bcc30fa808fd67dded080c79ff',
  driver:'f10a678b7906f58236de5cdba17b7125f3834ff2edfcb116b66db6eac9ec38b8'
}

studies.pressure = {
  ...studies.gzip, build:'caee4aea60d712d6',
  revision:'e829c6cde77a961f80046987ba4366222ef72c23',
  driver:'121d07f2bf9ac022c8a8c403b11bc2e38abd5c273dcc0131b7a8a7e4c14bbdf8'
}

studies.api = {
  ...studies.gzip, build:'76b66eb3d9d994be',
  sdk:'sha512-l0ney6lC3MAkPw/BwznJ21EL2S8t/aLuKjAqrAhyZFvC9/AWNXluLQXmQhkANG3i++1M8K3cvuAs615OCGoiGw==',
  revision:'a012a259cb9ea4ff442ca95325c4308fb26ac544',
  driver:'3c78ab3fc4cb0032a1e36f7a9ed58c326a58d199fc203f96145913228ace0d3b'
}
studies.candidate = {
  ...studies.api, build:'5b7c424fd0e39c8a', siteBuild:'fe0f3ef6d4f41dd8',
  revision:'f2a929d491daa8dfa228216e359d63276831397f'
}
studies.repeats = {
  ...studies.candidate,
  revision:'f13e435c1c45edcd57c2f6f96a938dedd38ed486',
  driver:'7407f95de5215ea22741a04bc18e467113ffb8b03d0da5c729e921bbafdd1ce7'
}
studies.burst = {
  sdk:'sha512-Xebj1R/UnsqWNhYjUUUJ04LUov394qxBi7mVa+KoX7GAV4ZaaVMNiYAwj4Tqysz4+GIrKvhltCnoginaWU2x/w==',
  listeners:{
    'darwin-arm64':'403d4dd7f12cfae443ae7893a4df79796ad516592e0b66470fe6b893d240999a',
    'linux-arm64':'a3ed1d8d4e02647b01513fb6893f2eca9b3d242b5f76621511a62d3bb67d62ee'
  }
}

studies.ranges = {
  ...studies.candidate,
  sdk:'sha512-xyAYsARlSQ/QWfOLjhupnmSdHpYd7WMxcQJ61jhheB6f1QpzoMYpSy7xBeLh0Zo9ZPnTEn6+1vtFBs1wXAooUA==',
  revision:'5df3df189bbb53ed0ec9896abe4c7ef3fbd9284f',
  driver:'9964a9f7612656dc9cdbba030e2b66c2e355fe47c800c321313e4c4e3efe8975',
  listeners:{
    'darwin-arm64':'7f93c2dc39b765e10fbe35b7c91c6d3ba8816b7d464a39a8db54161abeae6c48',
    'linux-arm64':'735a1c4278157371a3edebf8afcf086712c3a865c0c92164ef3335da35cf0842'
  }
}

studies.headers = {
  ...studies.ranges, build:studies.api.build,
  sdk:'sha512-z3tB+3Cj0JNeHhNp1VLHyDJmVWbITNPWDuv5V4ba7/UMHfVYvwNwSIoOnYRiear6zpAK1x/f0bBvcpSxANv4FQ==',
  revision:'8b44cb7c25fa69b53c3b4ed1c684e71862321826',
  driver:'970070801e08618c430f0682d543fe16d3bb11096451f061992c669d751622a3'
}

export function peerPins(name) {
  const {sdk,listeners}=studies[name]
  return {sdk,listener:listeners['linux-arm64'],reference:control,original:upstream['linux-arm64']}
}

const handlers = {
  apiPulse: ['JSON',32,12288,40,'8335d484ad6ef18340d8bff32941d48a9fbc58ef3db1413a199bd31f675e7a9a'],
  apiOne: ['JSON, one client',1,3072,40,'8335d484ad6ef18340d8bff32941d48a9fbc58ef3db1413a199bd31f675e7a9a'],
  apiList: ['Async list',32,12288,1550,'58779a021cfa0fb60dd130d5dc948ed787d56f86f053c9ad2aff6b217df592e4'],
  apiParam: ['Route parameter',32,12288,15,'cc193f0523b54b2d86c3051793383fd62e6e2da0359784ef174ef23154c9e12d'],
  apiCookie: ['Read cookie',32,12288,28,'bd103d5dd20e522bd6403226228fbe07da89b7013920224fe99868c533b346fa']
}

// Freeze the workload definitions here so future harness changes cannot
// silently reinterpret the historical results. The final field is decoded
// bytes on a normal 200, before any optional gzip or conditional request.
const workloads = {
  oneSmall: ['Small HTML',1,2048,202],
  one64: ['64 KiB HTML',1,1024,66368],
  one256: ['256 KiB HTML',1,512,262978],
  oneFile: ['4 MiB file',1,96,4194304],
  paced256: ['256 KiB HTML at 512/s',4,512,262978],
  pacedFile: ['4 MiB file at 96/s',4,96,4194304],
  small: ['Small HTML',32,4096,202],
  mixed: ['Small HTML with 4 downloads',4,2048,202],
  html64: ['64 KiB HTML',16,1024,66368],
  html256: ['256 KiB HTML',16,512,262978],
  records: ['192 records',16,512,67130],
  gzip256: ['256 KiB HTML gzip',16,512,262978],
  json64: ['64 KiB cached JSON',32,1024,65766],
  json256: ['256 KiB cached JSON',16,512,262375],
  jsonGzip: ['256 KiB cached JSON gzip',16,512,262375],
  file256: ['256 KiB file',16,512,262144],
  file2048: ['2 MiB file',8,192,2097152],
  repeat: ['Repeat 256 KiB file',16,512,262144],
  file4096: ['4 MiB file',8,128,4194304],
  prebuilt: ['Public HTML',32,4096,198],
  prebuiltData: ['Public navigation',32,4096,223],
  private: ['Same URL with cookie',32,4096,200]
}
const liveHeaders = {
  prebuilt:workloads.prebuilt,
  prebuiltData:workloads.prebuiltData,
  private:['First private block',32,4096,200],
  privateWarm:['Repeat private block',32,4096,200],
  privateMany:['Private, more headers',32,8192,200],
  privateOne:['Private, one client',1,2048,200],
  apiCookie:handlers.apiCookie,
  apiMany:['API, more headers',...handlers.apiCookie.slice(1)],
  small:workloads.small
}
const downloads = {
  seek2048:['64 KiB of a 2 MiB file',8,192,2097152,'9b5e5b85832125b26389a27807f5c4deccbabc258bf9d0c318097fcfc2bca7a2'],
  seek4096:['64 KiB of a 4 MiB file',8,128,4194304,'291defa2d5b8d396c5424d4695ac1cbd455f685124b9437cc9c9c983e96aed32'],
  small:workloads.small,
  html256:workloads.html256,
  json256:workloads.json256,
  file256:workloads.file256,
  file2048:workloads.file2048,
  repeat:workloads.repeat,
  file4096:workloads.file4096,
  prebuilt:workloads.prebuilt,
  prebuiltData:workloads.prebuiltData,
  private:workloads.private
}
const reads = {
  oneParam:['Route parameter',1,2048,247],
  param:['Route parameter',32,4096,247],
  plain:['No loader argument',32,4096,199],
  oneSmall:workloads.oneSmall,
  one64:workloads.one64,
  small:workloads.small,
  html256:workloads.html256,
  records:workloads.records,
  json64:workloads.json64,
  private:workloads.private
}
const compressed = {
  zip8:['8 KiB HTML',16,1024,9022],
  zip16:['16 KiB HTML',16,1024,17216],
  oneZip64:workloads.one64,
  zip64:workloads.html64,
  records:['192 records',16,768,67130],
  gzip256:workloads.gzip256,
  jsonGzip:workloads.jsonGzip
}
const compressedPages = {
  siteGzip:['Public homepage',16,768,46383],
  siteOnePrivate:['Homepage with cookie',1,384,46383],
  siteTwoPrivate:['Homepage with cookie',2,512,46383],
  siteGzipPrivate:['Homepage with cookie',16,768,46383],
  siteOneGuidePrivate:['Guide with cookie',1,384,23463],
  siteGzipGuidePrivate:['Guide with cookie',16,768,23463]
}
const finalPages = {
  siteGzip:compressedPages.siteGzip,
  siteGzipPrivate:compressedPages.siteGzipPrivate,
  siteGzipGuidePrivate:compressedPages.siteGzipGuidePrivate,
  siteOnePrivate:compressedPages.siteOnePrivate
}
const finalFiles = {
  file256:workloads.file256,
  repeat:workloads.repeat,
  file4096:workloads.file4096,
  prebuilt:workloads.prebuilt,
  prebuiltData:workloads.prebuiltData,
  private:workloads.private,
  html256:workloads.html256,
  json256:workloads.json256
}
const pacedReads = {
  pacedRead:['File read alone',4,512,197],
  pacedSteady:['Even spacing',4,512,197],
  pacedBurst:['Bursts of eight',4,512,197]
}
const configured = {
  redirect: ['307 redirect',32,4096,0],
  redirectNav: ['Navigation redirect',32,4096,24],
  file256: workloads.file256
}
const competition = {
  quiet: ['Small HTML alone',4,null,202],
  fixed: ['Small HTML with 128 MiB/s of downloads',4,null,202]
}
const pages = study => ({
  siteHome: ['Homepage',16,768,study.home],
  siteGuide: ['Getting started gzip',16,768,23463],
  siteNav: ['Guide navigation gzip',16,768,4929],
  siteReport: ['Benchmark report',8,192,study.report],
  sitePrivate: ['Homepage with cookie',16,768,study.home],
  ...(study===studies.reads && {
    siteProxy:['Homepage with forwarding headers',16,768,study.home],
    siteProxyPrivate:['Forwarding headers plus cookie',16,768,study.home]
  })
})

function same(values) {
  assert.equal(new Set(values).size,1,'Inconsistent samples')
}

function positive(...numbers) {
  for (const value of numbers) assert.ok(Number.isFinite(value) && value>0)
}

function timing(row) {
  positive(row.ttfb,row.p50,row.p95,row.p99)
  assert.ok(row.ttfb<=row.p50 && row.p50<=row.p95 && row.p95<=row.p99)
}

function decision(name,modern) {
  if (name.startsWith('api')) return 'none'
  if (name.startsWith('site')) return modern && !name.endsWith('Private') ? 'prerender' : 'fresh'
  if (name.startsWith('json')) return 'hit'
  if (name.startsWith('prebuilt') && modern) return 'prerender'
  if (['oneSmall','small','mixed','quiet','fixed'].includes(name)) return 'none'
  if (/file|repeat|redirect|seek/i.test(name)) return undefined
  return 'fresh'
}

function checkPressure(row) {
  const t=row.traffic
  assert.ok(t)
  assert.deepEqual([t.clients,t.target,t.count,t.burst],[8,1600,3200,row.name==='pacedBurst'])
  assert.deepEqual([t.decision,t.status,t.encoding,t.decodedBytes],['fresh',200,'gzip',66368])
  for (const value of [t.sha,t.logical,t.source]) assert.match(value,sha)
  assert.ok(Number.isSafeInteger(t.bytes) && t.bytes>0 && t.bytes<t.decodedBytes)
  positive(t.p50,t.p95,t.p99)
  assert.ok(t.p50<=t.p95 && t.p95<=t.p99)
  assert.ok(0<=t.late95 && t.late95<=t.late99 && t.late99<=t.p99 && t.late95<=t.p95)
}

function checkBlock(row,[,clients,count,bytes,digest],study) {
  const {name,id,bulk,pace} = row
  const modern = id==='blood' || id==='node' || (id==='archive' && name!=='siteProxy')
  const seek=study===studies.ranges && name.startsWith('seek')
  const partial=seek && (id==='blood' || id==='node')
  const status = partial ? 206 : name==='repeat' && modern ? 304 : name==='redirect' ? 307 : 200
  assert.equal(row.range,seek?'bytes=1572997-1638532':undefined)
  assert.equal(row.contentRange,partial?'bytes 1572997-1638532/'+bytes:undefined)
  if (seek) {
    assert.equal(row.source,digest)
    assert.equal(row.logical,digest)
  }
  const gzip = study===studies.gzip || (study===studies.candidate && name.startsWith('site')) ||
    ['gzip256','jsonGzip','siteGuide','siteNav'].includes(name)
  if (id==='standalone' && name.startsWith('site') && bytes===study.home) bytes=study.standalone
  if ([studies.gzip,studies.pressure,studies.candidate,studies.repeats,studies.ranges].includes(study)) assert.equal(row.decodedBytes,bytes)
  if (study===studies.headers) {
    assert.equal(row.decodedBytes,bytes)
    if (name==='private') positive(row.probeMs)
    else assert.equal(row.probeMs,undefined)
    if (!name.startsWith('api')) assert.equal(row.calls,undefined)
  }
  if (study===studies.api || (study===studies.headers && name.startsWith('api'))) {
    assert.equal(row.calls,count+count/8)
    assert.equal(row.decodedBytes,bytes)
    assert.equal(row.sha,digest)
    assert.equal(row.logical,digest)
  }
  if (study===studies.pressure && name!=='pacedRead') checkPressure(row)
  else assert.equal(row.traffic,undefined)
  if (count===null) {
    count=row.count
    assert.ok(Number.isSafeInteger(count) && count>0)
    assert.ok(count/row.rate>=1.999,'Incomplete foreground interval')
  }
  assert.deepEqual([row.clients,row.count,row.processes,row.status],[clients,count,processes[id],status])
  assert.equal(row.decision,decision(name,modern))
  assert.equal(row.location,name==='redirect'?'/prebuilt':undefined)
  assert.equal(row.redirect,name==='redirectNav'?'1':undefined)
  assert.equal(row.encoding,gzip?'gzip':'identity')
  for (const value of [row.sha,row.logical,row.source]) assert.match(value,sha)
  if (gzip) assert.ok(Number.isSafeInteger(row.bytes) && row.bytes>0 && row.bytes<bytes)
  else if (partial) {
    assert.equal(row.bytes,65536)
    assert.equal(row.sha,'6cc94f817d836eba21b4898109f0a2f1504e27e14c516eede7ec87c800e32364')
  } else {
    assert.equal(row.bytes,status===304?0:bytes)
    assert.equal(row.sha,status===304?hash(''):row.source)
  }
  timing(row)
  positive(row.ttfb95,row.rate,row.rss)
  assert.ok(row.ttfb<=row.ttfb95 && row.ttfb95<=row.p95)
  assert.ok(Number.isFinite(row.cpu) && row.cpu>=0)
  assert.equal(!!bulk,name==='mixed' || name==='fixed')
  if (bulk) {
    assert.equal(bulk.clients,4)
    assert.equal(bulk.bytes,4194304)
    positive(bulk.count,bulk.mibPerSecond)
    assert.ok(Number.isSafeInteger(bulk.count))
    assert.ok(Math.abs(bulk.count*4*row.rate/row.count-bulk.mibPerSecond)<1e-6)
    if (name==='fixed') {
      assert.equal(bulk.count,64)
      assert.equal(bulk.targetMiB,128)
      assert.ok(Number.isFinite(bulk.maxLate) && bulk.maxLate>=0)
      assert.ok(Number.isFinite(bulk.last) && bulk.last>=1968 && bulk.last<=count/row.rate*1000+1)
    }
  }
  assert.equal(!!pace,name.startsWith('paced'))
  if (pace) {
    timing(pace)
    assert.equal(pace.target,study===studies.pressure ? 256 : count)
    if (study===studies.pressure) assert.ok(count/row.rate>=(count-1)/pace.target)
    assert.ok(0<=pace.late95 && pace.late95<=pace.late99)
    for (const key of ['ttfb','p50','p95','p99']) assert.ok(pace[key]>=row[key])
  }
}

export function validate(data,target,routing=false,site=false,edition='initial',matched=false) {
  const {host,framework,binaries,rounds,idle,slow,rows} = data
  const study=studies[edition]
  assert.ok(study && [routing,site,matched].filter(Boolean).length<=1)
  const zipped = edition==='gzip'
  const pressure = edition==='pressure'
  const headers = edition==='headers'
  assert.equal(framework.headers,headers?true:undefined)
  const api = edition==='api' || headers
  const repeats = edition==='repeats'
  const ranges = edition==='ranges'
  assert.equal(framework.ranges,ranges?true:undefined)
  const candidate = edition==='candidate'||repeats
  assert.equal(framework.passes,repeats?4:undefined)
  if (repeats) assert.ok(!site)
  const followup = edition==='reads' || zipped || pressure || api || ranges
  assert.equal(framework.ioPressure,pressure ? true : undefined)
  assert.equal(framework.compression,zipped || pressure || (candidate && site) ? true : undefined)
  if (pressure || api || ranges) assert.ok(!site && host.node!=='v24.5.0')
  if (api || candidate || ranges) {
    assert.deepEqual(framework.skipped,api?['/api/album/[id]','/api/list','/api/pulse']:undefined)
    assert.equal(data.clock.length,2)
    checkHost(data.clock)
    assert.ok(data.clock[0].wall<=Date.parse(host.started) && Date.parse(host.finished)<=data.clock[1].wall+1000)
  }
  if (followup) {
    const previous=headers ? studies.ranges : ranges ? studies.burst : api ? studies.gzip : edition==='reads' ? studies.archive : studies.reads
    assert.ok(!routing && !matched)
    assert.equal(framework.build,site?study.siteBuild:study.build)
    assert.equal(framework.archive,previous.sdk)
    assert.notEqual(framework.archive,framework.integrity)
    assert.equal(binaries.archive,previous.listeners[target])
    assert.equal(framework.loaders,!site && edition==='reads')
  } else {
    assert.equal(framework.archive,undefined)
    assert.equal(framework.loaders,candidate?false:undefined)
    if (candidate) {
      assert.ok(!routing && !matched)
      assert.equal(framework.build,site?study.siteBuild:study.build)
    }
  }
  const suite = ranges ? downloads : repeats ? {private:workloads.private} : candidate ? (site ? finalPages : finalFiles) :
    headers ? liveHeaders : api ? handlers : pressure ? pacedReads : zipped ? (site ? compressedPages : compressed) :
    matched ? competition : site ? pages(study) : routing ? configured : followup ? reads : workloads
  const engines = routing ? ids.slice(0,3) : followup ? [...ids,'archive'] : ids
  assert.equal(rounds,engines.length*2)
  assert.equal(host.os+'-'+host.arch,target)
  if (followup && !site && target==='darwin-arm64') assert.ok(['v22.18.0','v24.5.0'].includes(host.node))
  else assert.equal(host.node,target==='linux-arm64'?'v22.24.0':'v22.18.0')
  assert.equal(host.image,target==='linux-arm64'?image:undefined)
  assert.equal(framework.react,'19.3.1')
  assert.ok(Date.parse(host.started)<Date.parse(host.finished))
  assert.equal(framework.target,target)
  assert.equal(framework.routing,routing)
  assert.equal(framework.site,site)
  assert.equal(framework.matched,edition==='initial'?undefined:matched)
  assert.equal(framework.version,'0.2.0-alpha.19')
  assert.equal(framework.integrity,study.sdk)
  assert.equal(framework.reference,control)
  assert.equal(framework.revision,study.revision)
  assert.equal(framework.driver,study.driver)
  assert.match(framework.build,/^[0-9a-f]{16}$/)
  assert.deepEqual(Object.keys(binaries).sort(),engines.toSorted())
  for (const id of engines) assert.match(binaries[id],sha)
  assert.equal(binaries.blood,study.listeners[target])
  assert.equal(binaries.reference,upstream[target])
  assert.equal(idle.length,rounds*engines.length)
  const passes=framework.passes??1
  assert.equal(rows.length,idle.length*Object.keys(suite).length*passes)
  assert.equal(slow.length,suite.file2048?idle.length:0)
  // Replay the complete schedule, including the reverse cycle. Reordering
  // workloads or picking a replacement block changes the comparison.
  const order = ['blood','node','reference','standalone','archive'].slice(0,engines.length)
  const names = Object.keys(suite)
  const rotate = (values,i) => values.map((_,j)=>values[(i+j)%values.length])
  let block=0, index=0
  for (let i=0;i<rounds;i++) {
    const sequence=rotate(order,i)
    if (i>=order.length) sequence.reverse()
    for (const id of sequence) {
      const tree=idle[block]
      assert.deepEqual([tree.round,tree.id,tree.processes],[i+1,id,processes[id]])
      positive(tree.rss,tree.main)
      if (slow.length) {
        const s=slow[block]
        assert.deepEqual([s.round,s.id],[i+1,id])
        positive(s.before,s.paused,s.after)
        assert.deepEqual([s.clients,s.bytes,s.sha],[48,2097152,rows.find(r=>r.name==='file2048').source])
      }
      const blocks = headers ? [...names.slice(0,4),...rotate(names.slice(4),i)] : rotate(names,i)
      for (let pass=1;pass<=passes;pass++) for (const name of blocks) {
        const row=rows[index++]
        assert.deepEqual([row.round,row.id,row.name],[i+1,id,name])
        assert.equal(row.pass,repeats?pass:undefined)
        checkBlock(row,suite[name],study)
      }
      block++
    }
  }
  for (const name of Object.keys(suite)) {
    const group = rows.filter(r=>r.name===name)
    same(group.map(r=>r.logical))
    same(group.filter(r=>r.id!=='standalone').map(r=>r.source))
    if (zipped || (candidate && site)) {
      // Before and after the scheduling change, including the Node listener,
      // the actual compressed responses must be byte-for-byte identical.
      const regular=group.filter(r=>['archive','blood','node'].includes(r.id))
      same(regular.map(r=>r.sha))
      same(regular.map(r=>r.bytes))
    }
    for (const id of engines) {
      const perEngine = group.filter(r=>r.id===id)
      same(perEngine.map(r=>r.sha))
      same(perEngine.map(r=>r.bytes))
    }
  }
  if (headers) {
    const file=target==='linux-arm64'?target:'macos'
    const previous=load('ranges/'+file)
    const control=load('api/'+file)
    assert.equal(binaries.node,control.binaries.node)
    assert.equal(binaries.standalone,control.binaries.standalone)
    for (const r of rows) {
      if (r.name.startsWith('api')) continue
      if (r.name==='prebuiltData') {
        // Adding the four API routes changed the route ID in the JSON.
        assert.equal(r.logical,'610c8d49d3191413b7853b3f98f39e4fe0a41f82b95b7e3f7fff70d19b99662c')
        assert.equal(r.source,r.id==='standalone'
          ? '5a2a37986887eb89e4813c19e323a21b0a78e6baf9d5d70790f1436ebc03a6b9'
          : '708eb6c9fcc556fd740850197e179c691ae3808707ff4897afa127a2ef6f6373')
      } else {
        const name=r.name.startsWith('private')?'private':r.name
        const before=previous.rows.find(b=>b.name===name && b.id===r.id)
        assert.deepEqual([r.source,r.logical],[before.source,before.logical])
      }
    }
  }
  if (candidate || ranges) {
    // Check every uncompressed body against an independently archived run.
    const base=load((site?'gzip/':'archive/')+(target==='linux-arm64'?target:'macos')+(site?'-site':''))
    assert.equal(binaries.node,base.binaries.node)
    for (const r of rows) {
      const before=base.rows.find(b=>b.name===r.name.replace('seek','file') && b.id===(r.id==='archive'?'blood':r.id))
      assert.deepEqual([r.source,r.logical],[before.source,before.logical])
    }
  }
  if (pressure) {
    const gzip=rows.flatMap(r=>r.traffic?[{id:r.id,...r.traffic}]:[])
    same(gzip.map(r=>r.logical))
    same(gzip.filter(r=>r.id!=='standalone').map(r=>r.source))
    for (const id of engines) {
      same(gzip.filter(r=>r.id===id).map(r=>r.sha))
      same(gzip.filter(r=>r.id===id).map(r=>r.bytes))
    }
    same(gzip.filter(r=>['archive','blood','node'].includes(r.id)).map(r=>r.sha))
  }
  if (followup) {
    const identical = headers ? [['private','privateWarm','privateMany','privateOne'],['apiCookie','apiMany']] :
      ranges ? [['file2048','seek2048'],['file4096','seek4096']] :
      api ? [['apiPulse','apiOne']] : pressure ? [Object.keys(pacedReads)] : zipped
      ? (site ? [['siteGzip','siteOnePrivate','siteTwoPrivate','siteGzipPrivate'],['siteOneGuidePrivate','siteGzipGuidePrivate']] : [['oneZip64','zip64']])
      : (site ? [['siteHome','sitePrivate','siteProxy','siteProxyPrivate']] : [['oneParam','param'],['oneSmall','small']])
    for (const names of identical) {
      const group=rows.filter(r=>names.includes(r.name))
      same(group.map(r=>r.logical))
      for (const id of engines) same(group.filter(r=>r.id===id).map(r=>r.source))
    }
  }
}

export function validateSoak(data,edition='initial') {
  const {windows,count} = data
  assert.equal(data.target,'darwin-arm64')
  assert.equal(data.integrity,studies[edition].sdk)
  assert.equal(data.pages,19)
  assert.ok(data.bytes>32*1024*1024)
  assert.equal(data.seconds,600)
  assert.ok(data.ms>=600000)
  positive(data.replaceMs)
  const batches=count.conditional
  assert.ok(batches>10000)
  if (edition==='headers') {
    assert.equal(data.clock.length,2)
    checkHost(data.clock)
    assert.ok(data.clock[1].wall-data.clock[0].wall>=data.ms-1)
  }
  assert.deepEqual(count,{public:batches+1,private:5*batches,conditional:batches,stale:batches,
    ...(edition==='headers'?{partial:batches+1}:{}),
    cancelled:Math.ceil(batches/10),large:Math.ceil(batches/10)+2})
  if (edition==='gzip' || edition==='headers') {
    const stats=data.gzip
    assert.ok(stats)
    const {requests,decoded,wire,min,max}=stats
    assert.ok([requests,decoded,wire,min,max].every(Number.isSafeInteger))
    assert.equal(requests,count.private)
    assert.ok(min>=16384 && min<max && max<131072)
    assert.ok(wire>requests && wire<decoded)
    assert.ok(min*requests<decoded && decoded<max*requests)
  } else assert.equal(data.gzip,undefined)
  assert.ok(windows.length>=58)
  assert.equal(windows[0].replaced,false)
  assert.equal(windows.at(-1).replaced,true)
  for (const [i,w] of windows.entries()) {
    positive(w.listenerFD,w.listenerRSS,w.rss,w.totalFD)
    assert.ok(w.ms>(windows[i-1]?.ms??0) && w.ms<=data.ms)
    assert.ok(w.batch>(windows[i-1]?.batch??0) && w.batch<=batches)
    assert.equal(w.replaced,w.ms>=300000)
    assert.ok(w.listenerRSS<64)
  }
  const descriptors=windows.map(w=>w.listenerFD)
  assert.ok(Math.max(...descriptors)-Math.min(...descriptors)<32)
}

export function median(samples) {
  const values=samples.toSorted((a,b)=>a-b)
  const n=values.length
  assert.ok(n>0)
  return (values[Math.floor(n/2)]+values[Math.floor((n-1)/2)])/2
}

const line = cells => '| '+cells.join(' | ')+' |'
function table(head,rows) {
  return [line(head),line(head.map((_,i)=>i?'---:':'---')),...rows.map(line),''].join('\n')
}

function compare(data,suite,show,score=row=>row.p50) {
  const followup = !!data.framework.archive
  const engines = followup ? ['reference','archive','blood','node','standalone'] : ids.slice(0,Object.keys(data.binaries).length)
  const names = followup ? ['alpha.18','Earlier preview','Updated preview','Direct Node','Standalone'] : titles.slice(0,engines.length)
  const summary=[]
  for (const [name,[label,clients]] of Object.entries(suite)) {
    const group = data.rows.filter(row=>row.name===name)
    const trial = id => group.filter(row=>row.id===id).sort((a,b)=>a.round-b.round)
    const values=engines.map(id=>show(trial(id),name))
    const old=trial(followup?'archive':'reference')
    const wins=trial('blood').filter((row,i)=>score(row)<score(old[i])).length
    summary.push([label,clients,...values,wins+'/'+data.rounds])
  }
  return table(['Workload','Clients',...names,'Wins'],summary)
}

function med(rows,fn,places=3) {
  return median(rows.map(fn)).toFixed(places)
}

const latency = rows => ['ttfb','p50','p95'].map(key=>med(rows,r=>r[key])).join(' / ')
const resources = rows => med(rows,r=>r.rate,0)+' / '+med(rows,r=>r.cpu,1)

function matchedTraffic(data) {
  const downloads=id=>data.rows.filter(r=>r.id===id && r.name==='fixed').map(r=>r.bulk)
  const detail=(label,fn)=>[label,...ids.map(id=>fn(downloads(id)))]
  return [
    '### Equal download volume',
    '',
    'Four foreground clients repeatedly fetch small HTML for two seconds. Four other sockets download exactly 64 files of 4 MiB each, staggered across that window. Times show first byte p50 / completion p50 / completion p95 in ms. Foreground request counts vary with latency. The background delivery columns include all scheduled downloads.',
    '',
    compare(data,competition,latency),
    table(['Download measure',...titles],[
      detail('Median delivered MiB/s',rows=>med(rows,r=>r.mibPerSecond,2)),
      detail('Slowest dispatch delay, ms',rows=>Math.max(...rows.map(r=>r.maxLate)).toFixed(2)),
      detail('Latest completion, ms',rows=>Math.max(...rows.map(r=>r.last)).toFixed(2))
    ]),
    'Foreground requests per second / server CPU microseconds per foreground request, including transfers.',
    '',
    compare(data,competition,resources)
  ]
}

function section(data,routing,site,matched) {
  const sitePages=pages(matched?studies.archive:studies.initial)
  const {host,framework,rows,rounds,idle,slow}=data
  const total=rows.concat(routing.rows,site.rows,matched?.rows??[]).reduce((n,r)=>n+r.count,0)
  const group=(name,id)=>rows.filter(r=>r.name===name && r.id===id)
  const detail=(label,fn)=>[label,...ids.map(fn)]
  const memory=(label,list,field)=>detail(label,id=>med(list.filter(r=>r.id===id),field,2))
  const paced = ['paced256','pacedFile'].map(name=>detail(workloads[name][0],id=>{
    const rows=group(name,id)
    return ['p50','p95','late95'].map(k=>med(rows,r=>r.pace[k])).join(' / ')
  }))
  const heading = host.os==='linux'?'Linux ARM64 in Docker':'macOS ARM64'
  return [
    '## '+heading,
    '',
    [host.cpu==='unknown'?'Docker guest':host.cpu,host.cpus+' logical CPUs available','Node '+host.node,'React '+framework.react,
      'build `'+framework.build+'`',total.toLocaleString('en-US')+' verified timed responses'].join(' · '),
    '',
    '### Vessel website',
    '',
    'Each cell shows first byte p50 / completion p50 / completion p95 in ms over '+rounds+' rounds. Build `'+site.framework.build+'` includes all 16 public pages. The cookie forces live rendering on the same homepage URL.',
    '',
    compare(site,sitePages,latency),
    'Actual response body bytes follow. Standalone minifies the homepage’s inline animation. Encoders also produce different gzip sizes.',
    '',
    table(['Workload',...titles],Object.entries(sitePages).map(([name,[label]])=>detail(label,
      id=>site.rows.find(r=>r.id===id && r.name===name).bytes))),
    '### Controlled response time',
    '',
    'First byte p50 / completion p50 / completion p95 in ms over '+rounds+' rounds.',
    '',
    compare(data,workloads,latency),
    '### Configured routing',
    '',
    'The same timing columns cover '+routing.rounds+' rounds on build `'+routing.framework.build+'`. Standalone lacks these redirect rules.',
    '',
    compare(routing,configured,latency),
    '### Scheduling and competing downloads',
    '',
    'For fixed rates the clock starts at the scheduled send. Each cell shows completion p50 / completion p95 / dispatch delay p95 in ms. The final row is aggregate background throughput during the small HTML test.',
    '',
    table(['Workload',...titles],[...paced,detail('Background MiB/s',id=>med(group('mixed',id),r=>r.bulk.mibPerSecond,1))]),
    ...(matched?matchedTraffic(matched):[]),
    '### Resident memory',
    '',
    'MiB summed across the server tree. Shared pages can count more than once. The paused-reader test starts a separate server and checks all 96 MiB on resume.',
    '',
    table(['Sample',...titles],[
      detail('Processes',id=>processes[id]),memory('Idle',idle,r=>r.rss),
      memory('Idle main process',idle,r=>r.main),
      memory('Before 48 paused readers',slow,r=>r.before),
      memory('While paused',slow,r=>r.paused),
      memory('Increase while paused',slow,r=>r.paused-r.before),
      memory('After reading',slow,r=>r.after)
    ]),
    '### Throughput and CPU',
    '',
    'Cells show completed requests per second / server CPU microseconds per foreground request. Background download CPU is included in the mixed case. Wins refer to median completion latency throughout.',
    '',
    compare(data,workloads,resources),
    compare(site,sitePages,resources),
    compare(routing,configured,resources)
  ].join('\n')
}

export function load(name) {
  const archive=readFileSync(new URL(name+'.json.gz',import.meta.url))
  return JSON.parse(gunzipSync(archive,{maxOutputLength:2*1024*1024}))
}

function recovery(soak) {
  const range=key=>{
    const values=soak.windows.map(w=>w[key])
    return Math.min(...values)+' to '+Math.max(...values)
  }
  const {count} = soak
  return [
    '## Sustained recovery test',
    '',
    'A separate '+soak.seconds+' second macOS run served '+soak.pages+' public paths ('+soak.bytes+' uncompressed bytes). After killing the renderer, '+(count.partial?'four':'three')+' public reads and identification of the new renderer took '+soak.replaceMs+' ms together. The test observed exactly one restart.',
    '',
    'Across '+soak.windows.length+' samples the listener held '+range('listenerFD')+' file descriptors and used '+range('listenerRSS')+' MiB of resident memory.',
    '',
    ...(soak.gzip ? [
      'All '+soak.gzip.requests+' private reads used gzip. The server returned '+soak.gzip.wire+' body bytes over the wire. The client checked the request marker and content of each decoded response ('+soak.gzip.min+' to '+soak.gzip.max+' bytes).',''
    ] : []),
    table(['Verified operation','Count'],[
      ['Small public HTML',count.public],['Large public HTML or JSON',count.large],
      ['Private or unlisted read',count.private],['Conditional file read',count.conditional],
      ...(count.partial?[['Resumed file read',count.partial]]:[]),
      ['Stale navigation',count.stale],['Cancelled download',count.cancelled]
    ])
  ]
}

function readComparison(edition) {
  const zipped=edition==='gzip'
  const read=name=>load(edition+'/'+name)
  const runs = [], sections = [], bodies = new Map()
  let requests = 0
  for (const [name,target,version,title] of [
    ['macos','darwin-arm64','v22.18.0','macOS ARM64'],
    ['linux-arm64','linux-arm64','v22.24.0','Linux ARM64'],
    ['macos-24','darwin-arm64','v24.5.0','macOS ARM64']
  ]) {
    const main = read(name)
    const site = !name.endsWith('-24') && read(name+'-site')
    validate(main,target,false,false,edition)
    assert.equal(main.host.node,version)
    if (site) {
      validate(site,target,false,true,edition)
      for (const id of ['archive','blood','node','reference']) assert.equal(main.binaries[id],site.binaries[id])
    }
    const pairs = [[main,zipped ? compressed : reads]]
    if (site) pairs.push([site,zipped ? compressedPages : pages(studies.reads)])
    for (const [data] of pairs) {
      for (const row of data.rows) {
        if (bodies.has(row.name)) assert.equal(row.logical,bodies.get(row.name),'Content changed across hosts')
        else bodies.set(row.name,row.logical)
        requests += row.count
      }
      runs.push(data.host)
    }
    const tables = show => pairs.map(([data,suite])=>compare(data,suite,show)).join('\n')
    sections.push('## '+title+' with Node '+version,'',
      'First byte p50 / completion p50 / completion p95 in milliseconds.','',tables(latency),
      'Completed requests per second / server CPU microseconds per request. Wins still count completion p50.','',tables(resources))
    if (zipped) sections.push(
      'Completion p99 in ms / server resident memory in MiB / compressed body bytes. Memory uses the larger sample before and after each block. It sums the server processes and can count shared pages twice. Wins still count completion p50.','',
      tables(rows=>[med(rows,r=>r.p99),med(rows,r=>r.rss,1),rows[0].bytes].join(' / ')))
  }
  runs.sort((a,b)=>Date.parse(a.started)-Date.parse(b.started))
  for (let i=1;i<runs.length;i++) assert.ok(Date.parse(runs[i-1].finished)<=Date.parse(runs[i].started))
  const soak=read('soak')
  validateSoak(soak,edition)
  const change=zipped
    ? 'All responses use gzip. The updated preview can compress overlapping responses from 16 KiB asynchronously. Both previews send identical bytes for every workload.'
    : 'The updated preview trims loader and tracing work and recognizes standard forwarding metadata.'
  return [
    zipped ? '# Compressed responses under load' : '# Live loaders and public pages behind a proxy','',
    'The [five-way comparison](README.md) verified '+requests.toLocaleString('en-US')+' timed responses. Cells show medians of ten rounds. Wins count rounds in which the updated default server had lower median completion latency than the earlier preview. In both previews Blood supervises one Node renderer. '+change,'',
    'All engines use the same app source, including the formatter change on the website. The three regular Vessel servers and direct Node share one build per fixture. Standalone uses a separate executable with its own V8. The two Mac runs vary the Node version for the regular servers.','',
    ...sections,...recovery(soak)
  ].join('\n')
}

function pressureComparison() {
  const report=[],runs=[]
  let foreground=0,background=0
  for (const [file,target,os] of [['macos','darwin-arm64','macOS'],['linux-arm64','linux-arm64','Linux']]) {
    const data=load('gzip/'+file+'-pressure')
    validate(data,target,false,false,'pressure')
    const baseline=load('gzip/'+file)
    validate(baseline,target,false,false,'gzip')
    // The foreground fixture is new, but the background page and all
    // regular server executables must match the compression comparison.
    for (const id of ids.concat('archive').filter(id=>id!=='standalone'))
      assert.equal(data.binaries[id],baseline.binaries[id])
    const logical=baseline.rows.find(r=>r.name==='zip64').logical
    for (const row of data.rows) {
      foreground+=row.count
      if (row.traffic) {
        assert.equal(row.traffic.logical,logical)
        background+=row.traffic.count
      }
    }
    runs.push(data)
    const show=fn=>compare(data,pacedReads,fn,r=>r.pace.p95)
    const summary=(rows,field)=>['p50','p95','p99'].map(k=>med(rows,r=>r[field][k])).join(' / ')
    report.push('## '+os+' ARM64 with Node '+data.host.node,'',
      'File read and render, p50 / p95 / p99 in ms.','',
      show(rows=>summary(rows,'pace')),
      'The same small reads measured from actual send to completion, p50 / p95 / p99 in ms. These exclude dispatch delay.','',
      show(rows=>['p50','p95','p99'].map(k=>med(rows,r=>r[k])).join(' / ')),
      'Concurrent gzip response, p50 / p95 / p99 in ms.','',
      show(rows=>rows[0].traffic?summary(rows,'traffic'):'n/a'),
      'Dispatch delay p95 in ms for the small reads / concurrent responses, then server CPU in µs per completed request of either kind.','',
      show(rows=>[med(rows,r=>r.pace.late95),rows[0].traffic?med(rows,r=>r.traffic.late95):'n/a',
        med(rows,r=>r.cpu*r.count/(r.count+(r.traffic?.count??0)),1)].join(' / ')))
  }
  same(runs.flatMap(d=>d.rows.map(r=>r.logical)))
  assert.ok(Date.parse(runs[0].host.finished)<=Date.parse(runs[1].host.started))
  return [
    '# File reads during concurrent compression','',
    'The [compression comparison](README.md) also checks how a small page fares when large pages compete for the same server. The driver verified '+foreground.toLocaleString('en-US')+' small responses and '+background.toLocaleString('en-US')+' compressed responses. Cells show medians of ten rounds. In every table, wins count rounds in which the updated preview had a lower **small page p95** than the earlier preview.','',
    'Four foreground sockets requested 256 pages per second for two seconds. Each request carried a cookie. The live loader read a warm 4 KiB JSON file and rendered one title on every request. The standalone compiler embeds this literal file, so its result includes different I/O work. For the other engines, asynchronous filesystem work can compete with gzip.','',
    'Eight other sockets requested the 64 KiB live page at 1,600 requests per second, either evenly spaced or in groups of eight every 5 ms. The quiet control sent only the small reads. Latencies start at the scheduled send, include any delay starting a request and end when the full response arrives. The generator uses one clock to signal the scheduled sockets and waits for every request. It may occupy a CPU core while timing the sends. The CPU figures count only the server processes.','',
    ...report
  ].join('\n')
}

function handlerComparison() {
  const sections=[]
  let requests=0, calls=0, finished=0
  for (const [file,target,label] of [
    ['macos','darwin-arm64','macOS ARM64'],['linux-arm64','linux-arm64','Linux ARM64']
  ]) {
    const data=load('api/'+file)
    validate(data,target,false,false,'api')
    assert.ok(finished<=data.clock[0].wall)
    finished=data.clock[1].wall
    const base=load('gzip/'+file)
    for (const id of ['node','reference','blood','archive']) assert.equal(data.binaries[id],base.binaries[id])
    for (const row of data.rows) {
      requests+=row.count
      calls+=row.calls
    }
    sections.push('## '+label+' with Node '+data.host.node,'',
      'First byte p50 / completion p50 / completion p95 in ms. The wall clock and monotonic clock on the host differed by '+Math.abs(checkHost(data.clock))+' ms over this run.','',
      compare(data,handlers,latency),
      'Completed requests per second / CPU microseconds per request.','',
      compare(data,handlers,resources),
      'Completion p99 in ms / resident memory in MiB / JSON body bytes.','',
      compare(data,handlers,rows=>[med(rows,r=>r.p99),med(rows,r=>r.rss,1),rows[0].bytes].join(' / ')))
  }
  return [
    '# Fresh JSON responses','',
    'The [API study](README.md) verified '+requests.toLocaleString('en-US')+' timed responses and '+(calls-requests).toLocaleString('en-US')+' warmup responses. Each carried a unique call number within its block. All five servers returned identical JSON for each workload.','',
    'Each cell shows the median of ten rounds. Wins always count rounds with a lower completion p50 for the updated preview than for the earlier preview. CPU includes all server processes. Memory sums their resident sets and takes the larger sample before and after the block. This can count shared pages twice and miss temporary peaks.','',
    ...sections
  ].join('\n')
}

function candidateComparison() {
  const sections=[]
  const clocks=[]
  let total=0
  for (const [file,target,title] of [
    ['macos','darwin-arm64','macOS ARM64'],['linux-arm64','linux-arm64','Linux ARM64 in Docker']
  ]) {
    const pages=load('candidate/'+file+'-site')
    const files=load('candidate/'+file)
    const passes=load('candidate/'+file+'-private')
    for (const data of [pages,files,passes]) {
      validate(data,target,false,data===pages,data===passes?'repeats':'candidate')
      clocks.push(data.clock)
      for (const row of data.rows) total+=row.count
    }
    assert.deepEqual(passes.binaries,files.binaries)
    const repeated={...passes,rows:passes.rows.map(row=>({...row,name:'private'+row.pass}))}
    const suite=Object.fromEntries([1,2,3,4].map(pass=>['private'+pass,['Private block '+pass,32]]))
    sections.push('## '+title+' with Node '+pages.host.node,'',
      'Host wall and monotonic clocks differed by '+Math.abs(checkHost(pages.clock))+' ms on the site, '+Math.abs(checkHost(files.clock))+' ms on the fixtures and '+Math.abs(checkHost(passes.clock))+' ms in the private-only experiment.','',
      '### First byte p50 / completion p50 / completion p95 in ms','',
      compare(pages,finalPages,latency),compare(files,finalFiles,latency),compare(repeated,suite,latency),
      '### Requests per second / server CPU in µs per request','',
      compare(pages,finalPages,resources),compare(files,finalFiles,resources),compare(repeated,suite,resources),
      '### Body bytes / completion p99 in ms / sampled RSS in MiB','')
    const costs=rows=>[rows[0].bytes,med(rows,r=>r.p99),med(rows,r=>r.rss,1)].join(' / ')
    sections.push(compare(pages,finalPages,costs),compare(files,finalFiles,costs),compare(repeated,suite,costs),
      '### Idle server tree in MiB','',
      table(['Fixture',...titles],[pages,files].map(d=>[
        d===pages?'Website':'Files and pages',...ids.map(id=>med(d.idle.filter(r=>r.id===id),r=>r.rss,1))
      ])))
  }
  clocks.sort((a,b)=>a[0].wall-b[0].wall)
  for (let i=1;i<clocks.length;i++) assert.ok(clocks[i-1][1].wall<=clocks[i][0].wall)
  return [
    '# Phase 1 preview on the Vessel site and controlled fixtures','',
    'The four private blocks repeat the same 200-byte cookie request on one fresh server per configuration and round. Each block includes its own warmup and 4,096 timed requests. The mixed fixture row includes other workloads on the same processes.','',
    'The [delivery tests](README.md) checked '+total.toLocaleString('en-US')+' timed responses. Each cell shows the median of eight rounds. Wins always count rounds with lower median completion on Phase 1 than alpha.18. The [live catalog](../peers/UPDATED.md) and [API benchmark](../api/RESULTS.md) used the same SDK.','',
    'The site requested gzip with proxy headers. Controlled fixtures used identity encoding. On the repeat file request, Phase 1 and direct Node returned 304. The other two servers sent the full file. Only Phase 1 and direct Node served public snapshots. A cookie forced all four servers to run the loader. Standalone used a separate build with a smaller inline script on the homepage.','',
    'CPU and memory include all server processes. Memory samples can count shared pages twice and miss transient peaks. Each timed block used the larger of its before and after samples. Idle measurements preceded the first block on each fresh server.','',
    ...sections
  ].join('\n')
}

function rangeComparison() {
  const sections=[]
  const clocks=[]
  let total=0
  for (const [file,target,title] of [
    ['macos','darwin-arm64','macOS ARM64'],['linux-arm64','linux-arm64','Linux ARM64 in Docker']
  ]) {
    const data=load('ranges/'+file)
    validate(data,target,false,false,'ranges')
    clocks.push(data.clock)
    for (const row of data.rows) total+=row.count
    sections.push('## '+title+' with Node '+data.host.node,'',
      'Host wall and monotonic clocks differed by '+Math.abs(checkHost(data.clock))+' ms.','',
      '### First byte p50 / completion p50 / completion p95 in ms','',
      compare(data,downloads,latency),
      '### Requests per second / server CPU in µs per request','',
      compare(data,downloads,resources),
      '### HTTP status / body bytes','',
      compare(data,downloads,r=>r[0].status+' / '+r[0].bytes),
      '### Memory with 48 paused 2 MiB downloads','',
      'The idle column uses the main test processes. The last three columns use separate servers, with resident memory summed across processes in MiB. Shared pages can count more than once.','',
      table(['Server','Idle','Before','Paused','After'],[
        ['reference','alpha.18'],['archive','Earlier preview'],['blood','Updated preview'],
        ['node','Direct Node'],['standalone','Standalone']
      ].map(([id,label])=>[label,med(data.idle.filter(r=>r.id===id),r=>r.rss,1),
        ...['before','paused','after'].map(k=>med(data.slow.filter(r=>r.id===id),r=>r[k],1))]))
    )
  }
  assert.ok(clocks[0][1].wall<clocks[1][0].wall)
  return [
    '# Resumable file reads in the regular server','',
    'The [experiment](README.md) verified '+total.toLocaleString('en-US')+' timed responses. Each cell shows the median of ten rounds. Wins always compare the updated preview with the earlier [queue fix](../burst/README.md) on completion p50. Each round started five fresh servers, one at a time.','',
    'For each slice the driver requested bytes 1,572,997 through 1,638,532 inclusive. Only the updated default listener and direct Node sent 64 KiB. The other servers sent the whole file. This comparison includes the benefit of transferring fewer bytes. Use the whole-file rows to compare equal work. The repeat request uses the previous response’s ETag when available.','',
    'The two previews and direct Node can serve the public pages from the build. A cookie forces a live loader. Alpha.18 and standalone rendered every page. The four Node configurations shared the same production build. Standalone compiled the same source separately.','',
    ...sections
  ].join('\n')
}

export function validateBuilds(data) {
  assert.equal(data.driver,'2b2cbdbc7e0348f3a1554ad86af229a2caf55d6bee4f41d17a2201f5df491fac')
  assert.equal(data.original,'5a78a7b21847c83656d665a22ec2f581a000b3f88da10f27769465d6fd2ba1e5')
  assert.equal(data.vessel,studies.headers.sdk)
  assert.equal(data.reference,control)
  assert.equal(data.platform,'darwin-arm64')
  assert.equal(data.node,'v22.18.0')
  assert.deepEqual(data.versions,{
    react:'19.3.1','react-dom':'19.3.1',typescript:'6.0.3',
    '@types/node':'22.18.0','@types/react':'19.3.4','@types/react-dom':'19.3.0'
  })
  assert.equal(data.files,108)
  assert.equal(data.rounds,12)
  assert.equal(data.blocks.length,48)
  assert.equal(data.clock.length,2)
  checkHost(data.clock)
  let total=0
  for (const [i,b] of data.blocks.entries()) {
    const round=1+Math.floor(i/4)
    const extra=(round%2 ? i%4<2 : i%4>=2) ? 0 : 100
    assert.equal(b.round,round)
    assert.equal(b.extra,extra)
    assert.equal(b.version,(i%2===0) === (round%4===1 || round%4===2) ? 'reference' : 'vessel')
    assert.equal(b.verified,101+extra)
    assert.equal(b.clean.build,b.repeat.build)
    assert.match(b.clean.build,/^[0-9a-f]{16}$/)
    for (const r of [b.clean,b.repeat]) {
      assert.equal(r.initial,232030)
      assert.ok(Number.isFinite(r.elapsed))
      for (const t of [r.types,r.bundle]) assert.ok(Number.isSafeInteger(t) && t>0 && t<=r.elapsed)
      total+=r.elapsed
    }
  }
  assert.ok(total<=data.clock[1].monotonic-data.clock[0].monotonic)
  assert.equal(hash(JSON.stringify(data)),'2c27f49a1c421358578feb4be456f260e6a7ba3c2150a4762338529ce4c38a3c')
}

function buildComparison(data) {
  validateBuilds(data)
  const summary=[]
  for (const extra of [0,100]) {
    const blocks=version=>data.blocks.filter(b=>b.version===version && b.extra===extra)
    const before=blocks('reference')
    const after=blocks('vessel')
    for (const step of ['clean','repeat']) {
      const entry=list=>['elapsed','bundle','types'].map(k=>med(list,b=>b[step][k],1)).join(' / ')
      const ratios=after.map((b,i)=>100*(b[step].elapsed/before[i][step].elapsed-1))
      summary.push([101+extra,step,entry(before),entry(after),median(ratios).toFixed(1)+'%',
        ratios.filter(x=>x<0).length+'/'+data.rounds])
    }
  }
  return [
    '## Production builds on macOS ARM64','',
    'Each cell shows median elapsed / bundle / type check times in milliseconds across twelve rounds. Elapsed time includes launching the CLI. Bundling and type checking overlap. Change is the median of paired differences in elapsed time as a percentage of alpha.18. Negative values mean a shorter build. Wins count rounds where the preview finished sooner.','',
    table(['Routes','Build','alpha.18','Updated preview','Change','Wins'],summary),
    'Both packages rejected a type error before the measurements. Each pair used a clean directory and then rebuilt without changes. After each pair, the test started default Vessel and checked every route, for '+data.blocks.reduce((n,b)=>n+b.verified,0).toLocaleString('en-US')+' responses in total. All builds reported '+data.blocks[0].clean.initial.toLocaleString('en-US')+' uncompressed initial JavaScript bytes on the homepage.',''
  ]
}

function liveComparison() {
  const sections=[]
  let count=0, calls=0, finished=0
  for (const [file,target,label] of [
    ['macos','darwin-arm64','macOS ARM64'],['linux-arm64','linux-arm64','Linux ARM64']
  ]) {
    const data=load('headers/'+file)
    validate(data,target,false,false,'headers')
    assert.ok(data.clock[0].wall>=finished)
    finished=data.clock[1].wall
    for (const row of data.rows) {
      count+=row.count
      calls+=row.calls??0
    }
    sections.push('## '+label+' with Node '+data.host.node,'',
      'First private request after the public blocks, in ms. Each server made ten starts. These separate probes include opening the loopback connection. Wins here count lower first request times.','',
      compare(data,{private:['First private request',1]},rows=>med(rows,r=>r.probeMs),r=>r.probeMs),
      'First byte p50 / completion p50 / completion p95 in ms. The host clocks differed by '+Math.abs(checkHost(data.clock))+' ms over the run.','',
      compare(data,liveHeaders,latency),
      'Completed requests per second / CPU microseconds per request.','',
      compare(data,liveHeaders,resources),
      'Completion p99 in ms / resident memory in MiB / body bytes.','',
      compare(data,liveHeaders,rows=>[med(rows,r=>r.p99),med(rows,r=>r.rss,1),rows[0].bytes].join(' / ')))
  }
  const soak=load('headers/soak')
  validateSoak(soak,'headers')
  assert.ok(soak.clock[0].wall>=finished)
  return [
    '# Live reads after public traffic','',
    'The [test](README.md) verified '+count.toLocaleString('en-US')+' timed responses on five servers. Counting timed and warmup API reads together, '+calls.toLocaleString('en-US')+' replies had unique call numbers within their blocks. Each API reply echoed the request cookie.','',
    'Each cell shows the median of ten rounds. The earlier preview is the [download build](../ranges/README.md). The updated preview constructs a single header collection for live reads. Wins compare the updated and earlier previews on completion p50 unless stated otherwise. Server CPU includes all processes. Memory sums their resident sets and takes the larger sample before and after the block. Shared pages can count more than once.','',
    ...sections,...buildComparison(load('headers/build')),...recovery(soak)
  ].join('\n')
}

export function report(edition='initial') {
  if (edition==='headers') return liveComparison()
  if (edition==='ranges') return rangeComparison()
  if (edition==='candidate') return candidateComparison()
  if (edition==='api') return handlerComparison()
  if (edition==='pressure') return pressureComparison()
  if (edition==='reads' || edition==='gzip') return readComparison(edition)
  assert.ok(['initial','archive'].includes(edition))
  const updated=edition==='archive'
  const read=name=>load(updated?'archive/'+name:name)
  const runs=[]
  function platform(target,prefix) {
    const main=read(prefix)
    const routing=read(prefix+'-routing')
    const site=read(prefix+'-site')
    const matched=updated && read(prefix+'-competition')
    validate(main,target,false,false,edition)
    validate(routing,target,true,false,edition)
    validate(site,target,false,true,edition)
    runs.push(main.host,routing.host,site.host)
    if (matched) {
      validate(matched,target,false,false,edition,true)
      runs.push(matched.host)
      assert.equal(matched.framework.build,main.framework.build)
      assert.equal(matched.binaries.standalone,main.binaries.standalone)
      const expected=main.rows.find(r=>r.name==='small').source
      for (const row of matched.rows) assert.equal(row.source,expected)
    }
    for (const other of [routing,site,matched].filter(Boolean)) {
      for (const id of ['blood','node','reference']) assert.equal(main.binaries[id],other.binaries[id])
      assert.equal(main.host.node,other.host.node)
      assert.equal(main.host.image,other.host.image)
      assert.equal(main.framework.react,other.framework.react)
    }
    return section(main,routing,site,matched)
  }
  const mac=platform('darwin-arm64','macos')
  const linux=platform('linux-arm64','linux-arm64')
  const soak=read('soak')
  validateSoak(soak,edition)
  runs.sort((a,b)=>Date.parse(a.started)-Date.parse(b.started))
  for (let i=1;i<runs.length;i++) assert.ok(Date.parse(runs[i-1].finished)<=Date.parse(runs[i].started))
  return [
    updated?'# Default Vessel with the shared page archive':'# Phase 1 response delivery',
    '',
    'See the [method and interpretation](README.md). Regenerate with `node native/experiments/phase1/report.mjs'+(updated?' archive':'')+'`. Each number is the median of per-round measurements. Wins count rounds in which default Vessel completed a median request faster than alpha.18. Differences in work matter. A repeat file request gets a 304 on Phase 1 and direct Node, and a full 200 on alpha.18 and standalone. Public page rows compare an explicit snapshot with live rendering on the older engines.',
    '',
    mac,
    linux,
    ...recovery(soak)
  ].join('\n')
}

if (process.argv[1]===fileURLToPath(import.meta.url)) process.stdout.write(report(process.argv[2]))
