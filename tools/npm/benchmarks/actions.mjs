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
  const names=pilot?['api','actions']:orders[0]
  const programs=new Map(names.map(name=>[name,prepare(name)]))
  const chrome=await chromium.launch({channel:'chrome'})
  details.chrome=chrome.version()
  try {
    for(const order of pilot?[names]:smoke?[orders[0]]:orders) {
      const round=[]
      for(const name of order) {
        const cwd=join(home,name,'db'+details.rounds.length)
        mkdirSync(cwd)
        const service=await launch(programs.get(name),{cwd,workers:details.workers})
        try {
          const clicks=await browserWrites(chrome,service.url,smoke?4:10)
          const traffic=[]
          for(const clients of [1,8,32]) {
            await concurrentWrites(service.url,name!=='api',clients,2)
            traffic.push(await concurrentWrites(service.url,name!=='api',clients,
              smoke?8:Math.max(32,256/clients)))
          }
          round.push({name,clicks,traffic})
          console.error(name,clicks.map(x=>x.sample.p50+'ms').join(' / '),clicks[1].steady[0].requests,
            traffic.at(-1).perSecond+' confirmed/s')
        } finally {await service.stop()}
      }
      details.rounds.push(round)
    }
  } finally {await chrome.close()}
  console.log(JSON.stringify(details,null,2))
}
try {await run()} finally {rmSync(home,{recursive:true,force:true})}
