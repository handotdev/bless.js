// Repeat the atomic-save regression on an instrumented scratch copy.
// The real packed tests and edit-to-paint comparison run without instrumentation.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,cpSync,renameSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {root,serve,digest} from '../../tests/support.mjs'
import {installRefresh} from '../bench/refresh-input.mjs'

const [which='baseline',name='watch-'+Date.now(),n='64',mode='ordinary']=process.argv.slice(2)
assert(['ordinary','split'].includes(mode))
assert(/^[a-z0-9-]+$/.test(name) && ['baseline','working','release'].includes(which))
const runs=Number(n)
assert(Number.isSafeInteger(runs)&&runs>0&&runs<=1000)
const out=join(root,'standalone/evidence',name+'.json')
writeFileSync(out,'',{flag:'wx'})
const dir=mkdtempSync(join(root,'.work/edits-'))
const report={which,runs,mode,source:digest(import.meta.filename),started:new Date(),node:process.version,events:[],passed:false}
const save=()=>writeFileSync(out,JSON.stringify(report,null,2)+'\n')
const file=join(dir,'app/page.tsx')
const src=i=>'export default function Page(){return <h1>Saved '+String(i).padStart(4,'0')+'</h1>}'
let server
try {
  const installed=join(dir,'node_modules/blessjs')
  mkdirSync(join(dir,'node_modules'))
  if(which==='working')cpSync(join(root,'packages/blessjs'),installed,{recursive:true})
  else report.pack=installRefresh(which,dir)
  const code=join(installed,'src/dev.mjs')
  report.dev=digest(code)
  let dev=readFileSync(code,'utf8')
  const trace=String.raw`
    function trace(kind,...xs) {
      try {console.log('watch-event',performance.now().toFixed(2),kind,...xs.map(String))}catch{}
    }
  `
  dev=trace+dev.replace('const now = stat(file)','const now = stat(file); trace("direct",file,event,now && version(now),entry.last)')
    .replace('const info = stat(file)','const info = stat(file); trace("directory",file,info && version(info),entry.last)')
    .replace('scan ||= structural','trace("schedule",structural,!!building); scan ||= structural')
    .replace('const refresh = dirty','trace("compile",dirty); const refresh = dirty')
    .replace('if (file && (file.startsWith', 'trace("event",event,name,file); if (file && (file.startsWith')
  writeFileSync(code,dev)
  report.instrumented=digest(code)
  mkdirSync(join(dir,'app'))
  writeFileSync(file,src(0))
  cpSync(join(root,'tests/fixture/tsconfig.json'),join(dir,'tsconfig.json'))
  server=await serve(dir,{mode:'dev',engine:'blood',bin:join(installed,'bin/bless.mjs')})
  const check=async i=>assert((await(await server.get('/')).text()).includes('Saved '+String(i).padStart(4,'0')))
  await check(0)
  await wait(200)
  for(let i=1;i<=runs;i++){
    const before=server.logs().slice(-128)
    const atomic=i%16===1, split=mode==='split' && i%4===0
    const splitMs=split?(i%8===0?48:3):0
    if(atomic){writeFileSync(join(dir,'page.next'),src(i));renameSync(join(dir,'page.next'),file)}
    else {
      if(split){writeFileSync(file,'');await wait(splitMs)}
      writeFileSync(file,src(i))
    }
    // An HTTP read can trigger changes.ensure itself. Count the output
    // from the file watch first, including late updates under load.
    const start=performance.now()
    const recent=()=>{
      const text=server.logs()
      const offset=text.lastIndexOf(before)
      assert(offset>=0,'Lost log boundary')
      return text.slice(offset+before.length).replaceAll(dir,'<root>')
    }
    while(!recent().includes('Updated in ') && performance.now()-start<2000)await wait(8)
    const observedMs=Math.round(performance.now()-start)
    await wait(160)
    const log=recent()
    const count=log.match(/Updated in /g)?.length??0
    const compiles=log.match(/ compile true/g)?.length??0
    report.events.push({i,atomic,split,splitMs,observedMs,count,compiles,log})
    if(count!==1||compiles!==1)console.log('Unexpected count',i,count,compiles,log.slice(-560))
    await check(i)
    if(i%8===0)save()
  }
  // A deliberately empty file must still reach the builder. Verify a
  // subsequent edit restores the page without restarting the server.
  if(mode==='split'){
    const previous=server.logs().slice(-128)
    writeFileSync(file,'')
    const t=performance.now()
    while(!server.logs().slice(server.logs().lastIndexOf(previous)+previous.length).includes(' compile ') && performance.now()-t<2000)await wait(10)
    report.emptyFileMs=Math.round(performance.now()-t)
    assert(report.emptyFileMs<2000,'A deliberately empty script did not rebuild')
    await wait(160)
    writeFileSync(file,src(runs+1))
    const until=performance.now()+3000
    while(performance.now()<until){
      await wait(40)
      if((await (await server.get('/')).text()).includes('Saved '+String(runs+1).padStart(4,'0')))break
    }
    await check(runs+1)
    report.restored=true
  }
  report.anomalies=report.events.filter(e=>e.count!==1||e.compiles!==1).map(e=>e.i)
  console.log(which,'anomalies',report.anomalies)
  report.passed=!report.anomalies.length
  if(!report.passed)process.exitCode=1
} catch(error){report.error=error.message.replaceAll(dir,'<root>');throw error}
finally {try{await server?.stop()}finally{report.finished=new Date();save();rmSync(dir,{recursive:true,force:true})}}
