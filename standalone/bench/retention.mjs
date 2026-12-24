// Isolate the benchmark client's retention of UUIDs, outside all HTTP
// trials. Synthetic documents use the lengths of two 100-page preflights.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {digest,json,root} from '../../tests/support.mjs'
import {validateHTML} from '../../bench/http.mjs'
const dir=join(root,'standalone/evidence/bench')
const [label,mode,size]=process.argv.slice(2)
const count=10000
const tracks=['Water Music','Paper Planes','First Light','Soft Focus','Night Drive','Near Field','Main Street',
  'Midnight Sun','After Rain','Blue Hour','Silver Line','Red Planet'].map(v=>'<li>'+v+'</li>').join('')
function item(i,bytes){
  const id='10000000-9000-4000-8000-'+String(i).padStart(12,'0')
  const page='<header>Frequency FM</header><main data-record="blue-hour" data-serial="'+id+'">'+
    '<h1>Listening room</h1><b>blue-hour</b><input aria-label="Search"><button>Picks 0</button><ol>'+tracks+
    '</ol><a href="/">Browse all</a><footer>'+id+'</footer></main></html>'
  const doc=Buffer.from(page.padStart(bytes)).toString()
  const capture=/<main data-record="([^"]+)" data-serial="([^"]+)">/.exec(doc)[2]
  const selected=mode==='capture'?capture:mode==='copy'?Buffer.from(capture,'ascii').toString('ascii'):validateHTML(doc,'blue-hour')
  assert.equal(selected,id)
  return selected
}
if(mode){
  assert(['capture','copy','validator'].includes(mode))
  for(let i=0;i<1000;i++)item(i,+size)
  const heap=()=>{globalThis.gc();globalThis.gc();return process.memoryUsage().heapUsed}
  const initial=heap(),seen=new Set()
  for(let i=0;i<count;i++)seen.add(item(i,+size))
  const final=heap()
  assert.equal(seen.size,count)
  console.log(JSON.stringify({mode,bytes:+size,initial,final,count,retainedPerId:(final-initial)/count}))
}else{
  assert(label && /^[a-z0-9-]+$/.test(label))
  const report={at:new Date(),node:process.version,v8:process.versions.v8,
    source:digest(import.meta.filename),driver:digest(join(root,'bench/http.mjs')),rows:[]}
  for(const name of ['initial-100','next-smoke-100']){
    const {bytes}=json(join(dir,name,'run.json')).http.find(b=>b.workload==='ssr'&&b.concurrency===1)
    for(const key of ['capture','copy','validator']){
      const raw=execFileSync(process.execPath,['--expose-gc',import.meta.filename,label,key,String(bytes.p50)],{
        cwd:root,env:{PATH:'',LANG:'en_US.UTF-8'},encoding:'utf8',timeout:30000})
      report.rows.push({...JSON.parse(raw),lengthSource:name})
    }
  }
  writeFileSync(join(dir,label+'.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
  console.table(report.rows)
}
