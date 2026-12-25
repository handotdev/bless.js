// Only writes a local file. All benchmark data is embedded for offline viewing.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {median} from './analyze.mjs'
const base=process.argv[2]
const read=file=>JSON.parse(readFileSync(join(base,'evidence',file)))
const data=read('linux.json')
const editorial=read('interpretation.json')
assert.equal(data.header.mode,'study')
assert.equal(data.sha256,'792b883b58a366f9eb5f4d2da5926618b5bc7ecf29fd0818b754e27e50ab4e56','This editorial report is tied to the launch run. Review the narrative before using new measurements.')
assert.equal(data.blocks.length,432)

assert.equal(data.blocks.reduce((n,b)=>n+b.failed,0),0)
const browser=existsSync(join(base,'evidence','browser.json'))?read('browser.json'):null
if(browser){
 assert(browser.complete&&!browser.pilot)
 assert.equal(browser.trials.length,72)
 const ids=new Set()
 for(const t of browser.trials) {
  assert.equal(browser.order[t.index][t.slot],t.arm)
  assert(t.firstClickMs>0&&t.attempts.length>0&&t.firstClickMs>=t.attempts[0])
  assert.equal(t.jsBytes,t.resources.filter(v=>v.js).reduce((n,b)=>n+b.bytes,0))
  assert.equal(t.totalBytes,t.resources.reduce((n,b)=>n+b.bytes,0))
  assert.equal(t.warmSerials.length,8)
  for(const uuid of [...t.warmSerials,t.chromeWarmup,t.serial]){assert(uuid&&!ids.has(uuid));ids.add(uuid)}
 }
 assert.equal(ids.size,720)
 for(const arm of browser.arms){
  const trials=browser.trials.filter(t=>t.arm===arm)
  assert.deepEqual(trials.map(t=>t.index),Array.from({length:12},(_,i)=>i))
  for(const field of ['firstClickMs','jsBytes','jsGzipBytes','totalBytes']){
   assert.equal(median(trials.map(t=>t[field])),browser.medians[arm][field])
  }
 }
}
const result={...data,editorial,browser:browser?{medians:browser.medians,paired:browser.paired}:null}
const template=readFileSync(new URL('./report.html.in',import.meta.url),'utf8')
assert.equal(template.split('DATA_HERE').length,2)
const html=template.replace('DATA_HERE',()=>JSON.stringify(result).replaceAll('<','\\u003c'))
assert(!html.includes('\u2014'))
writeFileSync(join(base,'Report.html'),html)
console.log(data.total,'Linux requests,',browser?.trials.length,'browser visits,',html.length,'characters')
