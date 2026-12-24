// Read only the fixed fields emitted by the runtime. Never dump an input
// line, a serialized exception or a user-controlled field on parse failure.
import {closeSync,constants,fstatSync,openSync,readSync} from 'node:fs'
import {parseArgs} from 'node:util'

const outcomes=['complete','disconnect','timeout','overload','rejected','shutdown','stream_error']
const phases=['request','modules','load','serialization','render','api','stream']
const causes=['exception','sqlite_busy','sqlite','deadline','cpu','capacity','transaction']
const operations=['none','open','wal','exec','get','all','run']
const workers=['time','worker','heap','allocated','active','queue','queuePeak','stopPending','timers','fetches','served',
  'aborted','errors','faults','timeouts','dbBusy','dbErrors','dbRetries','dbRollbacks','dbPrepares','dbReuses']
const shared=['time','droppedEvents','capacityRefusals','uploadBytes','inputBytes','responseBytes']
const metricsKeys=[...new Set([...workers,...shared])]
const timings=['routing','ingress','handler','modules','load','render']
const integer=(n,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=0&&n<=max
const idOK=s=>typeof s==='string'&&/^[1-9]\d{0,19}$/.test(s)&&BigInt(s)<=18446744073709551615n
const select=(r,names)=>Object.fromEntries(names.map(name=>[name,r[name]]))
const add=(o,k)=>{o[k]=(o[k]??0)+1}

// Pin the opened regular file and its initial size. Memory use stays bounded
// even if a trace is long or a line is damaged. Count incomplete tails.
function read(file,consume){
  const fd=openSync(file,constants.O_RDONLY|constants.O_NONBLOCK|constants.O_NOFOLLOW)
  let bad=0,partial='',tooLong=false
  try{
    const st=fstatSync(fd)
    if(!st.isFile())throw Error('Expected a regular diagnostics file.')
    const buffer=Buffer.alloc(65536)
    let pos=0
    while(pos<st.size){
      const n=readSync(fd,buffer,0,Math.min(st.size-pos,buffer.length),pos)
      if(!n){bad++;break}
      pos+=n
      const data=buffer.toString('latin1',0,n)
      let start=0
      while(start<data.length){
        const end=data.indexOf('\n',start)
        const piece=data.slice(start,end===-1?undefined:end)
        if(partial.length+piece.length>4096)tooLong=true
        if(!tooLong)partial+=piece
        if(end===-1)break
        let row
        if(!tooLong)try{row=JSON.parse(partial)}catch{}
        if(!row||typeof row!=='object'||!consume(row))bad++
        tooLong=false
        partial=''
        start=end+1
      }
    }
    return bad+Number(!!partial||tooLong)
  }finally{closeSync(fd)}
}

export function diagnose({log,id,metrics,trace}){
  if(id!==undefined&&!idOK(id))throw Error('Expected a decimal X-Vessel-Request-Id.')
  if(trace&&!id)throw Error('Choose a request ID for the trace lookup.')
  const summary={http:0,faults:0,statuses:{},outcomes:{},causes:{},sqlite:{},invalid:{}}
  const match=id?summary.request={id,events:[],extra:0}:null
  const append=event=>{
    if(match.events.length<4)match.events.push(event)
    else match.extra++
  }
  summary.invalid.log=read(log,r=>{
    if(r.v!==1||!integer(r.at)||!idOK(r.id))return false
    if(r.event==='http'&&outcomes.includes(r.outcome)&&integer(r.status,599)&&integer(r.us)){
      summary.http++
      add(summary.statuses,r.status)
      add(summary.outcomes,r.outcome)
      if(r.id===id)append(select(r,['event','at','status','outcome','us']))
    }else if(r.event==='error'&&integer(r.worker,15)&&phases.includes(r.phase)&&causes.includes(r.cause)&&
        operations.includes(r.operation)&&integer(r.sqlite,65535)){
      summary.faults++
      add(summary.causes,r.cause)
      if(r.sqlite)add(summary.sqlite,r.sqlite)
      if(r.id===id)append(select(r,['event','at','worker','phase','cause','operation','sqlite']))
    }else return false
    return true
  })
  if(metrics){
    const latest=new Map()
    summary.invalid.metrics=read(metrics,r=>{
      if(!integer(r.worker,15)||!metricsKeys.every(k=>integer(r[k])))return false
      if((latest.get(r.worker)?.time??0)<=r.time)latest.set(r.worker,select(r,workers))
      // Workers share these counters. Concurrent writes can arrive out of order.
      if((summary.latestProcess?.time??0)<=r.time)summary.latestProcess=select(r,shared)
      return true
    })
    summary.latestByWorker=[...latest.values()].sort((a,b)=>a.worker-b.worker)
  }
  if(trace)summary.invalid.trace=read(trace,r=>{
    if(!idOK(r.requestId)||!integer(r.worker,15)||!integer(r.at)||!integer(r.status,599)||
        !timings.every(k=>Number.isFinite(r[k])))return false
    if(r.requestId===id)append({event:'trace',...select(r,['at','worker','status']),ms:select(r,timings)})
    return true
  })
  return summary
}

if(import.meta.filename===process.argv[1]){
  try{
    const {values,positionals}=parseArgs({allowPositionals:true,options:{
      id:{type:'string'},metrics:{type:'string'},trace:{type:'string'},help:{type:'boolean'}
    }})
    if(values.help||positionals.length!==1){
      console.log('Usage  npm run report:production -- events.ndjson [--id DECIMAL] [--metrics workers.ndjson] [--trace spans.ndjson]')
      if(!values.help)process.exitCode=1
    }else{
      const data=diagnose({log:positionals[0],...values})
      console.log(JSON.stringify(data,null,2))
      if(data.request&&!data.request.events.length)process.exitCode=2
      if(Object.values(data.invalid).some(Boolean))process.exitCode=3
    }
  }catch{
    console.error('Cannot read diagnostics. Check the arguments, request ID, file permissions and file types.')
    process.exitCode=1
  }
}
