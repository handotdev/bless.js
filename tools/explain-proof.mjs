import { join,dirname } from 'node:path'
import { mkdtempSync, cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { setTimeout as wait } from 'node:timers/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { root, evidence, command, build, serve, explain, text, digest } from '../tests/support.mjs'
import { checkBrowser } from './explain-network.mjs'

const temp = mkdtempSync(join(root,'.work/explain-'))
const save = join(evidence,'explain')
mkdirSync(save,{recursive:true})
const write = (path,contents) => {
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,contents)
}
const observe = (name, result) => write(join(save,name+'.json'),JSON.stringify(result,null,2)+'\n')
const path = '/records/blue-hour'
const page = join(temp,'app/records/[slug]/page.tsx')
const logs = join(temp,'.bless/build/requests.json')
const header = {Accept:'application/vnd.bless+json'}
const snapshot = (name,href=path) => {
  const facts = explain(temp,href)
  const console = command(temp,['explain',href])
  assert.ok(!JSON.stringify(facts).includes('DONT_PRINT'))
  assert.ok(!console.includes('DONT_PRINT'))
  assert.ok(!console.includes('BLESS_SHOP_SERVER_ONLY'))
  assert.ok(console.split('\n').length<=25,'Keep normal explanations on one screen')
  observe(name,facts)
  write(join(save,name+'.txt'),console+'\n')
  return facts
}

try {
  for (const name of ['app','lib','public','tsconfig.json']) cpSync(join(root,'examples/shop',name),join(temp,name),{recursive:true})
  build(temp)
  const first=snapshot('unvisited')
  assert.equal(first.observed,null)
  assert.deepEqual(first.build.serverOnly,['lib/catalog.server.ts','lib/seed.server.ts'])
  const server = await serve(temp)
  try {
    const visit=async (target,options={})=>{
      const response=await server.get(target,options)
      await response.arrayBuffer()
      await wait(80)
      return response
    }
    const html = await visit(path,{headers:{'accept-encoding':'gzip'}})
    const miss=snapshot('detail')
    assert.equal(miss.observed.reuse.decision,'miss')
    assert.ok(miss.observed.timings.render>=0)
    assert.equal(miss.observed.reply.encoding,'gzip')
    assert.equal(miss.observed.reply.bodyBytes,Number(html.headers.get('content-length')))
    assert.ok(miss.observed.reply.decodedBytes>miss.observed.reply.bodyBytes)
    const response=await server.get(path,{headers:{...header,'accept-encoding':'identity'}})
    const raw=await response.text()
    await wait(80)
    const hit=snapshot('hit')
    assert.equal(hit.observed.reuse.decision,'hit')
    assert.equal(hit.observed.timings.render,null)
    assert.deepEqual(hit.observed.reply,{bodyBytes:Buffer.byteLength(raw),encoding:'identity',
      decodedBytes:Buffer.byteLength(raw),dataBytes:Buffer.byteLength(JSON.stringify(JSON.parse(raw).data))})
    assert.equal(hit.observed.reply.dataBytes,miss.observed.reply.dataBytes)
    await visit(path,{method:'HEAD'})
    assert.equal(explain(temp,path).observed.reply.bodyBytes,0)
    const secret=path+'?person=DONT_PRINT'
    await visit(secret,{headers:{Cookie:'session=DONT_PRINT'}})
    const before=digest(logs)
    const bypass=snapshot('private',secret)
    assert.equal(bypass.observed.reuse.reason,'Cookie')
    assert.equal(digest(logs),before)
    assert.ok(!text(logs).includes('DONT_PRINT'))
    assert.equal(explain(temp,secret+'&v=2').observed,null)
    assert.equal((await visit(path,{method:'POST'})).status,405)
    const refusal=explain(temp,path).observed
    assert.equal(refusal.status,405)
    assert.equal(refusal.method,'POST')
    assert.equal((await visit('/api/records',{method:'OPTIONS'})).status,204)
    assert.equal(explain(temp,'/api/records').observed.status,204)
    assert.equal(snapshot('static','/sleeves/blue-hour.svg').build.kind,'public')
  } finally { await server.stop() }

  const beforeChange=await checkBrowser(temp,path,first)
  // Local, synthetic npm input concentrates a measurable increase in a single
  // transitive dependency. Do not fetch or install any registry package.
  const packageDir=join(temp,'node_modules/@fixture/liner-notes')
  write(join(packageDir,'package.json'),JSON.stringify({name:'@fixture/liner-notes',version:'1.0.0',type:'module',exports:'./index.js',types:'./index.d.ts'}))
  const lines=Array.from({length:3000},(_,i)=>createHash('sha256').update('line '+i).digest('hex').slice(0,30))
  write(join(packageDir,'index.js'),'export const notes = '+JSON.stringify(lines))
  write(join(packageDir,'index.d.ts'),'export const notes: string[]')
  write(join(temp,'lib/notes.ts'),'export {notes} from "@fixture/liner-notes"')
  write(page,'import {notes} from "../../../lib/notes"\n'+text(page).replace('<h1>{title}</h1>','<h1>{title}</h1><p>{notes[title.length]}</p>').replace('seconds: 60','seconds: 12'))
  build(temp)
  const heavy=snapshot('increased')
  assert.equal(heavy.observed,null)
  assert.equal(heavy.build.cache.seconds,12)
  const { change }=heavy.build.browser
  assert.equal(change.gzipDeltaBytes,heavy.build.browser.gzipBytes-first.build.browser.gzipBytes)
  assert.ok(change.gzipDeltaBytes>40000)
  assert.deepEqual(change.largestIncrease.chain,['app/records/[slug]/page.tsx','lib/notes.ts','@fixture/liner-notes'])
  const after=await serve(temp)
  try {
    const html = await (await after.get(path)).text()
    assert.ok(html.includes(lines['Blue Hour'.length]))
  } finally { await after.stop() }
  const afterChange=await checkBrowser(temp,path,heavy)
  assert.equal(afterChange.cases[0].jsGzip-beforeChange.cases[0].jsGzip,change.gzipDeltaBytes)
  observe('browser',{beforeChange,afterChange})
  console.log('  ✓ Chrome saw the predicted script list, exact encoded lengths and gzip delta on both adapters')
  console.log('  ✓ Build-only, gzip HTML miss, identity navigation hit, actual bytes, private bypass, static file, methods and no replay')
  console.log('  ✓ Found @fixture/liner-notes via lib/notes.ts (+%d B total route gzip)',change.gzipDeltaBytes)
} finally { rmSync(temp,{recursive:true,force:true}) }
