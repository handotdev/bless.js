// Run after packing a private SDK. Write raw observations to stdout only.
// No external requests, browser profiles, app data or hosted services.
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cpus, release } from 'node:os'
import { chromium } from 'playwright'
import { command, digest, json, root, text } from '../../../tests/support.mjs'
import { testSDK } from '../../../tests/test-sdk.mjs'
import { createShop } from '../../../examples/shop-actions/create.mjs'
import { launch } from '../../../standalone/tests/service.mjs'
import { browserWrites, concurrentWrites } from './action-traffic.mjs'

const smoke=process.argv.includes('--quick')
const pilot=process.argv.includes('--pilot')
const repeat=process.argv.includes('--repeat-eight')
const extended=process.argv.includes('--extended')
if ([extended,repeat,pilot,smoke].filter(Boolean).length>1) throw Error('Choose one study at a time.')
const longer=extended || repeat
// Every flow and every client count runs first, second and last twice.
const loads=[[1,8,32],[32,8,1],[8,32,1],[1,32,8],[32,1,8],[8,1,32]]
const totals={1:4096,8:8192,32:16384}
const orders=[['api','redirect','actions'],['actions','redirect','api'],['redirect','actions','api'],
  ['api','actions','redirect'],['actions','api','redirect'],['redirect','api','actions']]
const work=join(root,'.work')
const manifest=json(join(work,'npm-release/manifest.json'))
const target=process.platform+'-'+process.arch
const home=mkdtempSync(join(work,'bench-actions-'))
const env={...process.env,VESSEL_RUNTIME_CACHE:join(home,'cache'),npm_config_offline:'true'}
const details={
  target,cpu:cpus()[0].model,os:release(),node:process.version,workers:4,
  sdk:manifest.framework,runtime:manifest.runtimes[target],apps:{},rounds:[]
}

function prepare(name) {
  const dir=join(home,name)
  const app=join(dir,'record-shop')
  createShop(app,{actions:name!=='api',sdk:'vessel-react'})
  if (name==='redirect') {
    // Explicitly ask for a redirect, even when the cookie is unchanged.
    const file=join(app,'lib/change.server.ts')
    writeFileSync(file,text(file).replace('  setPick(request,',
      '  headers.set("location", new URL(request.url).pathname)\n  setPick(request,'))
  }
  const bin=testSDK(app)
  const executable=join(dir,'server')
  command(app,['build','--standalone','--offline'],env,bin)
  const graph=json(join(app,'.vessel/build/manifest.json'))
  const route=graph.routes.find(r=>r.pattern==='/records/[slug]')
  const js=graph.assets.filter(a=>route.js.includes(a.path)).reduce((n,a)=>n+(a.compressed?a.gzip:a.bytes),0)
  renameSync(join(app,'dist/record-shop'),executable)
  details.apps[name]={js,hash:digest(executable)}
  rmSync(app,{recursive:true,force:true})
  return executable
}

async function run(){
  const names=pilot || repeat ? ['api','actions'] : orders[0]
  // Recheck the widest observed difference in adjacent, alternating pairs.
  const schedule=repeat ? Array.from({length:12},(_,i)=>i%2?[...names].reverse():names)
    : pilot || smoke ? [names] : orders
  const programs=new Map(names.map(name=>[name,prepare(name)]))
  const chrome=longer ? null : await chromium.launch({channel:'chrome'})
  if (chrome) details.chrome=chrome.version()
  else details.extended={totals:repeat?{8:totals[8]}:totals,warmupFraction:1/8}
  try {
    for(const order of schedule) {
      const round=[]
      for(const name of order) {
        const cwd=join(home,name,'db'+details.rounds.length)
        mkdirSync(cwd)
        const service=await launch(programs.get(name),{cwd,workers:details.workers})
        try {
          const clicks=chrome ? await browserWrites(chrome,service.url,smoke?4:10) : undefined
          const traffic=[]
          const levels=repeat ? [8] : extended ? loads[details.rounds.length] : [1,8,32]
          for(const clients of levels) {
            const count=longer ? totals[clients]/clients : smoke?8:Math.max(32,256/clients)
            await concurrentWrites(service.url,name!=='api',clients,longer?count/8:2)
            const block=await concurrentWrites(service.url,name!=='api',clients,count,longer)
            traffic.push(block)
            if (longer) console.error(name,clients,block.n,block.perSecond,'confirmed/s',block.readBack,'shelves')
          }
          round.push({name,clicks,traffic})
          if (clicks) console.error(name,clicks.map(x=>x.sample.p50+'ms').join(' / '),clicks[1].steady[0].requests,
            traffic.at(-1).perSecond+' confirmed/s')
        } finally {await service.stop()}
      }
      details.rounds.push(round)
    }
  } finally {await chrome?.close()}
  console.log(JSON.stringify(details,null,2))
}
try {await run()} finally {rmSync(home,{recursive:true,force:true})}
