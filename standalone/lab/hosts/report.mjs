// Local, independent readout. Keep experimental numbers out of the
// release totals. Reuse the offline brand, fonts and typeface notices.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFileSync,writeFileSync} from 'node:fs'
import {root,json} from '../../../tests/support.mjs'

const records=join(root,'standalone/evidence/bench/release-hosts')
const html=join(records,'index.html')
export function render(r,release){
  const style=release.match(/<style>([^]*?)<\/style>/)?.[1]
  const license=release.match(/<details><summary>Embedded typeface notices<\/summary><pre>([^]*?)<\/pre><\/details>/)?.[1]
  const logo=release.match(/<div class="logo">([^]*?)<\/div>/)?.[1]
  assert(style&&license&&logo)
  const {test,requests,blocks,rows,cold,launches,matches,busy,errors,disconnects,timeouts}=r
  assert.equal(errors+disconnects+timeouts,0)
  assert(!r.quick && test.rounds>=10 && blocks===test.rounds*test.arms.length*test.lanes.length)
  assert.equal(requests,blocks*test.samples)
  for(const row of rows)assert.equal(row.requests,test.samples*test.rounds)
  const data={test,requests,rows,cold,launches,matches,busy}
  return readFileSync(join(import.meta.dirname,'page.html.in'),'utf8')
    .replace('@@STYLE@@',()=>style).replace('@@LOGO@@',()=>logo)
    .replace('@@DATA@@',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
    .replace('@@LICENSE@@',()=>license)
}
export function checkPage(r){
  const source=readFileSync(join(root,'standalone/bench/results.html'),'utf8')
  const expected=render(r,source)
  assert(readFileSync(html,'utf8')===expected,'Rebuild the lab page')
}
if(import.meta.filename===process.argv[1]){
  const r=json(join(records,'summary.json'))
  if(!process.argv.includes('--check')){
    const source=readFileSync(join(root,'standalone/bench/results.html'),'utf8')
    writeFileSync(html,render(r,source))
  }
  checkPage(r)
  console.log('Verified offline host comparison',r.test.arms.length,'configurations')
}
