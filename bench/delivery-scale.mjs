// Build fresh projects and measure every stage, including release of the
// pinned build. Both adapters serve the exact same build in each pair.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { cpus, release } from 'node:os'
import { build, digest, json, root, serve } from '../tests/support.mjs'
import { testSDK } from '../tests/test-sdk.mjs'
import { prepareMeter, snapshot } from './system.mjs'

const [label,pages='10000',repeats='4',control] = process.argv.slice(2)
assert.match(label,/^[a-z0-9-]+$/)
const count = Number(pages), rounds = Number(repeats)
assert(Number.isSafeInteger(count) && count>10 && count<=30000)
assert(Number.isSafeInteger(rounds) && rounds>0 && rounds<=20)
const area = join(root,'.work/delivery')
mkdirSync(area,{recursive:true})
const output = join(area,label+'.json')
assert(!existsSync(output),'Pick a fresh label')
const sdk = json(join(root,'.work/npm-release/manifest.json'))
// The per-file control is a private, pre-archive Phase 1 build. It uses
// the same runtime tarballs. testSDK verifies every archive before unpacking.
const files = 'sha512-+IkT9siY/o8s/XLu/2awQQBl/PPJQ9dyoogjBqMA/HBOHM7x+VXgAHVAT/p4l8Usd73Wraxe315c3zJPk+el4w=='
const summary = {
  revision:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
  driver:digest(import.meta.filename), support:digest(join(root,'tests/support.mjs')),
  integrity:sdk.framework.integrity, control:control?files:undefined,
  target:process.platform+'-'+process.arch, os:release(), cpu:cpus()[0].model, node:process.version,
  count,rounds,rows:[]
}

function fixture(dir) {
  const folder = join(dir,'app/notes/[id]')
  mkdirSync(folder,{recursive:true})
  writeFileSync(join(dir,'tsconfig.json'),readFileSync(join(root,'tests/fixture/tsconfig.json')))
  writeFileSync(join(folder,'page.tsx'),`
    import type { LoadContext, PageProps } from 'vessel-react'
    export const prerender = true
    export function generateStaticParams(){return Array.from({length:${count}},(_,n)=>({id:String(n)}))}
    export function load({params}:LoadContext<'id'>){
      return {id:params.id,label:process.env.PHASE_SITE==='build'?'publication':'server',text:'article '+params.id}
    }
    export default function Page({data}:PageProps<typeof load>){
      return <main><h1>{data.text}</h1><p>{data.label}</p></main>
    }
  `)
}

async function check(server,index,html,cookie=false) {
  const headers = {...(cookie&&{cookie:'member=one'}),...(html?{}:{accept:'application/vnd.vessel+json'})}
  const res = await server.get('/notes/'+index,{headers})
  const built = !cookie && index<count
  assert.equal(res.status,200)
  assert.equal(res.headers.get('x-bless-cache')==='prerender',built)
  const label = built ? 'publication' : 'server'
  if (html) assert((await res.text()).includes('<h1>article '+index+'</h1><p>'+label+'</p>'))
  else assert.deepEqual((await res.json()).data,{id:String(index),label,text:'article '+index})
}

async function exercise(dir,bin,engine,meter) {
  const server = await serve(dir,{bin,engine,timeout:60000,env:{...process.env,PHASE_SITE:'live'}})
  const stat = {start:server.readyMs,clones:0,requests:0}
  try {
    const tree = snapshot(server.pid,meter)
    stat.rss = tree.rssMiB
    stat.processes = tree.processes.length
    const start = performance.now()
    for (let offset=0;offset<count;offset+=12) {
      const jobs = []
      for (let n=offset;n<Math.min(count,offset+12);n++) jobs.push(check(server,n,true),check(server,n,false))
      if (offset%240===0) jobs.push(check(server,offset,false,true))
      await Promise.all(jobs)
      stat.requests+=jobs.length
    }
    await check(server,count,false)
    stat.requests++
    stat.checked = performance.now()-start
    stat.rssAfter = snapshot(server.pid,meter).rssMiB
    const out = join(dir,'.vessel')
    const pinned = readdirSync(out).filter(n=>n.startsWith('run-'))
    assert.equal(pinned.length,1)
    const path = join(out,pinned[0],'build')
    stat.clones = existsSync(join(path,'prerender.bin'))?1:readdirSync(join(path,'prerender')).length
  } finally {
    const stopping = performance.now()
    await server.stop()
    stat.stop = performance.now()-stopping
  }
  assert(!readdirSync(join(dir,'.vessel')).some(n=>n.startsWith('run-')))
  return stat
}

async function run(round,kind,meter) {
  const dir = mkdtempSync(join(area,'pages-'))
  try {
    const options = kind==='files'
      ? {sdkDir:dirname(resolve(control)),manifest:{...sdk,framework:{...sdk.framework,filename:basename(control),integrity:files}}}
      : {manifest:sdk}
    const bin = testSDK(dir,options)
    fixture(dir)
    const start = performance.now()
    build(dir,{...process.env,PHASE_SITE:'build'},bin)
    const row = {round,kind,ms:performance.now()-start}
    const manifest = json(join(dir,'.vessel/build/manifest.json'))
    assert.equal(manifest.prerendered.length,count)
    row.bytes = manifest.prerendered.reduce((n,p)=>n+p.html.bytes+p.json.bytes,0)
    row.order = round%2===1 ? ['blood','node'] : ['node','blood']
    for (const engine of row.order) {
      row[engine] = await exercise(dir,bin,engine,meter)
      assert.equal(row[engine].clones,kind==='files'?count*2:1)
    }
    console.log(round,kind,'build',Math.round(row.ms),'Blood',Math.round(row.blood.start),'Node',Math.round(row.node.start))
    return row
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

const temp = mkdtempSync(join(area,'counter-'))
try {
  const meter = join(temp,'meter')
  prepareMeter(meter)
  for (let round=1;round<=rounds;round++) {
    const order = round%2===1?['archive','files']:['files','archive']
    for (const kind of control?order:['archive']) summary.rows.push(await run(round,kind,meter))
  }
  assert.equal(new Set(summary.rows.map(row=>row.bytes)).size,1)
  writeFileSync(output,JSON.stringify(summary,null,2)+'\n',{flag:'wx'})
  console.log('Checked',summary.rows.reduce((sum,row)=>sum+row.blood.requests+row.node.requests,0),'requests in',output)
} finally { rmSync(temp,{recursive:true,force:true}) }
