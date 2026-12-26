// Recheck only Vessel on the original Mac connection schedules. The launch
// study and the separate alpha.18 stress lab remain immutable.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { constants, cpSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { Agent } from 'node:http'
import { join, resolve } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { gzipSync } from 'node:zlib'
import { checkHost } from './clock.mjs'

const headers=process.argv[2]==='--headers'
const [lab,output,...archives] = process.argv.slice(headers?3:2).map(arg=>resolve(arg))
assert(lab && output && archives.length===3,'Use burst.mjs [--headers] lab new-output alpha18.tgz before.tgz after.tgz')
assert.equal(process.version,'v22.18.0')
assert.equal(process.platform+'-'+process.arch,'darwin-arm64')
const hash = bytes=>createHash('sha256').update(bytes).digest('hex')
const read = path=>JSON.parse(readFileSync(path))
const sha = path=>hash(readFileSync(path))
const clock = ()=>({wall:Date.now(),monotonic:Number(process.hrtime.bigint()/1000000n)})
const plans = {
  'open-18':'d3420182f0b17fb799f20879c543089ef2e5ac3ead595be47a29ecc3b91e4aba',
  'stress-18':'5fd7cdef86813a5e32c3c910fd16b4b6d2ddacafae6d579da6a9b3de312e11ac'
}
const reference='sha512-yjtOs5KG0RaJD9UC8sRAQzlJKI2c2bruL+HicjRXe/eTNlvS2r/r0dukMENFihtfTBUiJ0Om/jX3JLVQtRs4mg=='
const pins = headers ? {
  reference,
  ranges:'sha512-xyAYsARlSQ/QWfOLjhupnmSdHpYd7WMxcQJ61jhheB6f1QpzoMYpSy7xBeLh0Zo9ZPnTEn6+1vtFBs1wXAooUA==',
  live:'sha512-z3tB+3Cj0JNeHhNp1VLHyDJmVWbITNPWDuv5V4ba7/UMHfVYvwNwSIoOnYRiear6zpAK1x/f0bBvcpSxANv4FQ=='
} : {
  reference,
  api:'sha512-l0ney6lC3MAkPw/BwznJ21EL2S8t/aLuKjAqrAhyZFvC9/AWNXluLQXmQhkANG3i++1M8K3cvuAs615OCGoiGw==',
  fixed:'sha512-Xebj1R/UnsqWNhYjUUUJ04LUov394qxBi7mVa+KoX7GAV4ZaaVMNiYAwj4Tqysz4+GIrKvhltCnoginaWU2x/w=='
}
const ids = Object.keys(pins)
const dir = join(lab,'experiments')
const [opening,stress] = Object.entries(plans).map(([label,expected])=>{
  const path = join(lab,'receipts',label+'-plan.json')
  assert.equal(sha(path),expected)
  const plan = read(path)
  for (const [file,sum] of Object.entries(plan.scriptHashes)) assert.equal(sha(join(dir,file)),sum,file)
  return plan
})
const meter = sha(join(lab,'work/meter'))
assert.equal(meter,'fe39485b15e53390882a202ff70a2e4e07a2750976339a0d47f552ad135aba62')
assert.equal(sha(join(dir,'poster.svg')),'58c25e4faca61705e8e5ecf9f1a51a23b7d55bad528993b48156e55949ece2bb')
assert.equal(sha(join(dir,'wave.svg')),'2bed16930049804ef9281426a6607dff9fbe976c6fd6ec418aa7b58e7f3286bd')
process.env.LAB_HOME = output
const {node,serve,startup} = await import(join(dir,'server.mjs'))
const {snapshot,cost} = await import(join(dir,'cost.mjs'))
const {request,validate} = await import(join(dir,'http.mjs'))
const {concurrent} = await import(join(dir,'ceiling_clients.mjs'))
const binary = sha(node)
assert.equal(binary,'7bc30ef77e903a8c55b5a37593066215598f18069d0f054d4b90db5011749470')
const original = join(lab,'updates/alpha18/lab/local/apps/vessel')
assert.equal(sha(join(original,'package-lock.json')),opening.lock)
const inventory = folder => Object.fromEntries(readdirSync(folder,{recursive:true}).sort()
  .filter(name=>statSync(join(folder,name)).isFile()).map(name=>[name,sha(join(folder,name))]))
mkdirSync(output)
const builds = {}, contents = {}
for (const [i,id] of ids.entries()) {
  const cwd = join(output,id)
  mkdirSync(cwd)
  for (const file of ['app','public','package.json','tsconfig.json','package-lock.json','node_modules']) {
    cpSync(join(original,file),join(cwd,file),{recursive:true,verbatimSymlinks:true,mode:constants.COPYFILE_FICLONE,
      filter:path=>path!==join(original,'node_modules/vessel-react')})
  }
  const input = readFileSync(archives[i])
  assert.equal('sha512-'+createHash('sha512').update(input).digest('base64'),pins[id])
  const sdk = join(cwd,'node_modules/vessel-react')
  mkdirSync(sdk)
  execFileSync('tar',['-xzf','-','--strip-components','1','-C',sdk],{input})
  contents[id] = inventory(sdk)
  execFileSync(node,[join(sdk,'bin/vessel.mjs'),'build'],{cwd,stdio:'inherit',
    env:{PATH:process.env.PATH,HOME:output,npm_config_offline:'true',CI:'1'}})
  const manifest = join(cwd,'.vessel/build/manifest.json')
  const meta = read(manifest)
  assert.equal(meta.id,'f205b868cea5110f')
  assert.equal(meta.routes.length,101)
  builds[id] = {listener:contents[id]['bin/vessel-darwin-arm64'],manifest:sha(manifest),
    app:hash(JSON.stringify(inventory(join(cwd,'app')))),build:meta.id}
  assert.equal(builds[id].app,builds.reference.app)
}
const [,before,after]=ids
const files = new Set([...Object.keys(contents[before]),...Object.keys(contents[after])])
const changed = [...files].filter(file=>contents[before][file]!==contents[after][file])
assert.deepEqual(changed,headers?['src/runtime.mjs']:['bin/vessel-darwin-arm64','bin/vessel-linux-arm64','bin/vessel-linux-x64'])
assert.equal(builds[before].manifest,builds[after].manifest)
console.log('Matched',builds,'changed',changed)

// Store the result of every attempt including the warmup. Each little-endian
// u16 packs status in bits 0..9 (0 means transport), reuse in bit 10 and the
// client worker index in bits 11..12. The UUID digest is over successes only.
function encode(rows) {
  const vector = Buffer.alloc(rows.length*2)
  const digest = createHash('sha256')
  let valid = 0
  for (const [i,[code,reused,driver,serial]] of rows.entries()) {
    assert(code===0 || code===200 || (code>=400 && code<600))
    if (code===200) {
      assert(serial)
      digest.update(serial)
      valid++
    } else assert(!serial)
    vector.writeUInt16LE(code | (Number(!!reused)<<10) | (driver<<11),i*2)
  }
  return {vector:vector.toString('base64'),valid,serials:digest.digest('hex')}
}
const result = {plans,pins,builds,binary,meter,changed,lock:opening.lock,script:sha(import.meta.filename),
  host:startup(),clock:[clock()],waves:[],blocks:[]}
// Keep both original workload orders. Rotate the three Vessel versions and
// reverse the order every three starts to distribute predecessor effects.
function sequence(index) {
  const list = ids.map((_,i)=>ids[(i+index)%ids.length])
  return Math.floor(index/ids.length)%2 ? list.reverse() : list
}
async function launch(id,fn) {
  const cwd = join(output,id)
  await serve('vessel',async s=>{
    await wait(350)
    await fn(s)
  },{cwd})
  assert.equal(sha(join(cwd,'.vessel/build/manifest.json')),builds[id].manifest)
}
const seen = new Set()
for (const [round,pair] of opening.sequence.entries()) {
  for (const [slot,chunk] of pair.entries()) for (const id of sequence(2*round+slot)) {
    await launch(id,async s=>{
      const agents = Array.from({length:opening.level},()=>new Agent({keepAlive:true,maxSockets:1,maxFreeSockets:1}))
      const batches = [], prior = seen.size
      const at = Date.now()
      try {
        for (let i=0;i<opening.waves;i++) {
          const group = i===0?chunk:opening.level
          const rows = []
          for (let start=0;start<agents.length;start+=group) {
            rows.push(...await Promise.all(agents.slice(start,start+group).map(async agent=>{
              const r = await request(s.port,'/records/blue-hour',agent,15000)
              if (i===0) assert(!r.reused)
              const code = r.error ? 0 : r.status
              const serial = code===200 && validate(r,{workload:'ssr',engine:'blood',slug:'blue-hour',seen})
              return [code,r.reused,0,serial]
            })))
          }
          batches.push(encode(rows))
        }
      } finally { for (const agent of agents) agent.destroy() }
      const fresh = seen.size-prior
      assert.equal(fresh,batches.reduce((n,b)=>n+b.valid,0))
      result.waves.push({round,slot,id,chunk,pid:s.pid,at,fresh,batches})
      console.log('wave',round,id,chunk,batches.map(b=>opening.level-b.valid).join(','))
    })
  }
}
writeFileSync(join(output,'opening.json.gz'),gzipSync(JSON.stringify(result)))
for (const [round,pattern] of stress.pattern.entries()) for (const id of sequence(round)) {
  await launch(id,async s=>{
    const seen = new Set()
    async function run(slot,clients,recovery) {
      const at = Date.now(), prior = seen.size
      const r = await concurrent({engine:'blood',port:s.port,workload:'ssr',concurrency:clients,seen,threads:stress.threads,
        count:recovery?stress.recovery:stress.count,warmup:recovery?0:stress.warmup,timeout:15000,snapshot:()=>snapshot(s.pid)})
      const costs = cost(r)
      assert(costs.stable && costs.cpu!==null && costs.rss>0)
      const pack = rows=>encode(rows.map(row=>{
        const code = row[5] || 0
        if (code===200) assert(!row[9] && row[2]>0 && row[2]<=row[4])
        else assert((code===0 && row[9]) || row[9]==='HTTP '+code)
        return [code,row[7],row[11],row[8]]
      }))
      const warm = pack(r.warmSamples), timed = pack(r.samples)
      const fresh = seen.size-prior
      assert.equal(fresh,warm.valid+timed.valid)
      assert.equal(r.failed,r.count-timed.valid)
      result.blocks.push({round,slot,id,clients,recovery,at,pid:s.pid,fresh,warm,timed,
        before:r.before,after:r.after,ms:r.ms,complete:r.complete,costs})
      console.log('block',round,id,clients,recovery?'recovery':'regular',r.warmup-warm.valid,r.failed)
    }
    for (const [slot,[,clients]] of pattern.entries()) {
      await run(slot,clients,false)
      if (clients===256) await run(slot,32,true)
    }
  })
}
result.clock.push(clock())
console.log('Clock difference',checkHost(result.clock),'ms')
writeFileSync(join(output,'burst.json.gz'),gzipSync(JSON.stringify(result)+'\n',{level:9}),{flag:'wx'})
