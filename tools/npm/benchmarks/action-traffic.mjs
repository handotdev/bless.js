import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { setTimeout as wait } from 'node:timers/promises'
import { watchErrors } from '../../../tests/support.mjs'

const detail='/records/blue-hour'
const slug='blue-hour'
const api='/api/records'
const accept='application/vnd.vessel+json'
const round=n=>Math.round(n*1000)/1000
export function sample(values) {
  const sorted=[...values].sort((a,b)=>a-b)
  const at=q=>round(sorted[Math.ceil(q*sorted.length)-1])
  return {n:values.length,p50:at(.5),p95:at(.95),p99:at(.99)}
}

// One loopback proxy applies half the selected delay on each leg, including
// every redirect hop. It preserves the browser's actual Host and Origin.
async function relay(origin) {
  let rtt=0
  const visits=[]
  const server=createServer(async (req,res)=>{
    const delay=rtt/2
    if (delay) await wait(delay)
    const remote=request(origin+req.url,{method:req.method,headers:req.headers},async reply=>{
      if (delay) await wait(delay)
      if (req.url===api || req.url===detail) visits.push([req.method,reply.statusCode])
      res.writeHead(reply.statusCode,reply.headers)
      reply.pipe(res)
    })
    remote.on('error',()=>res.destroy())
    req.pipe(remote)
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  return {
    url:'http://127.0.0.1:'+server.address().port,
    delay(value) {rtt=value; visits.length=0},
    visits, close:()=>server[Symbol.asyncDispose]()
  }
}

// End at the second animation frame after both the saved button and the
// header count agree. Measure inside Chrome, excluding driver polling time.
export async function browserWrites(chrome,origin,reps,delays=[0,80]) {
  const proxy=await relay(origin)
  const reports=[]
  try {
    for (const rtt of delays) {
      proxy.delay(0)
      const page=await chrome.newPage({viewport:{width:1280,height:900}})
      const errors=watchErrors(page)
      page.setDefaultTimeout(6000)
      try {
        await page.goto(proxy.url+detail)
        await page.locator('html[data-bless-ready] [data-save="blue-hour"]:enabled').waitFor()
        await page.evaluate(()=>document.fonts.ready)
        const click=async initial=>{
          proxy.delay(rtt)
          const duration=await page.evaluate(async()=>{
            const button=document.querySelector('[data-save="blue-hour"]')
            const expected=button.getAttribute('aria-pressed')!=='true'
            const matches=()=>button.getAttribute('aria-pressed')===String(expected) &&
              document.querySelector('.counter').textContent===(expected?'1':'0')
            button.focus()
            return new Promise((resolve,reject)=>{
              const timeout=setTimeout(()=>reject(Error('No confirmation')),5000)
              const observer=new MutationObserver(()=>{
                if (!matches()) return
                observer.disconnect()
                requestAnimationFrame(()=>requestAnimationFrame(()=>{
                  clearTimeout(timeout)
                  if (!matches() || document.activeElement!==button) reject(Error('Lost confirmation or focus'))
                  else resolve(performance.now()-start)
                }))
              })
              observer.observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true})
              const start=performance.now()
              button.click()
            })
          })
          assert.equal(proxy.visits.filter(([method])=>method==='POST').length,1)
          const requests=proxy.visits.map(pair=>pair.join(' ')).join(' + ')
          return {ms:round(duration),requests,initial}
        }
        const first=await click(true)
        await click(false)
        const steady=[]
        for (let n=0;n<reps;n++) steady.push(await click(false))
        assert.deepEqual(errors,[])
        reports.push({rtt,first,steady,sample:sample(steady.map(row=>row.ms))})
      } finally {await page.close()}
    }
    return reports
  } finally {await proxy.close()}
}

// Each worker in the driver has its own authenticated session and alternates
// its requested state. Count a write only after checking the returned list.
export async function concurrentWrites(origin,actions,clients,reps,checkAfter=false) {
  const markers=['after-rain','melt-index','soft-focus','here-again','kite-season']
  assert(clients<=2**markers.length)
  const post=async (save,cookie,slug='blue-hour') => {
    const path=actions?'/records/'+slug:api
    const body=actions ? new URLSearchParams({slug,intent:save?'save':'remove'}) : JSON.stringify({slug,saved:save})
    const headers={origin,...(actions?{accept}:{'content-type':'application/json'}),...cookie?{cookie}:{}}
    return fetch(origin+path,{method:'POST',headers,body,redirect:cookie?'follow':'manual',signal:AbortSignal.timeout(12000)})
  }
  const cookies=await Promise.all(Array.from({length:clients},async()=>{
    const result=await post(true)
    assert.equal(result.status,actions?303:200)
    await result.arrayBuffer()
    return result.headers.get('set-cookie').split(';')[0]
  }))
  assert.equal(new Set(cookies).size,clients)
  // Give every shopper a different set of other picks, including one
  // empty set. Identical concurrent toggles alone would miss crossed reads.
  const canaries=await Promise.all(cookies.map(async (cookie,index)=>{
    const picks=[]
    for(const [bit,name] of markers.entries()) {
      if(!(index & (1<<bit))) continue
      const result=await post(true,cookie,name)
      assert.equal(result.status,200)
      const state=await result.json()
      picks.unshift(name)
      assert.deepEqual(actions?state.data.initial:state.picks,[...picks,slug])
    }
    return picks
  }))
  assert.equal(new Set(canaries.map(names=>names.join(','))).size,clients)
  const duration=[]
  let redirects=0,decoded=0
  const start=performance.now()
  await Promise.all(cookies.map(async (cookie,index)=>{
    const expected=canaries[index]
    for(let i=0;i<reps;i++) {
      const save=i%2===1
      const begin=performance.now()
      const result=await post(save,cookie)
      const body=await result.text()
      const elapsed=performance.now()-begin
      assert.equal(result.status,200)
      assert.match(result.headers.get('cache-control'),/no-store/)
      const state=JSON.parse(body)
      assert.deepEqual(actions?state.data.initial:state.picks,save?[slug,...expected]:expected)
      duration.push(elapsed)
      decoded+=Buffer.byteLength(body)
      if(result.redirected)redirects++
    }
  }))
  const elapsed=performance.now()-start
  assert.equal(duration.length,clients*reps)
  const report={clients,distinctShelves:canaries.length,redirects,decoded,ms:round(elapsed),
    perSecond:round(duration.length*1000/elapsed),...sample(duration)}
  if (checkAfter) {
    // Read every completed shelf through an independent page after the
    // timer. Both implementations expose the same saved-records loader.
    await Promise.all(cookies.map(async (cookie,i)=>{
      const result=await fetch(origin+'/saved',{headers:{accept,cookie},signal:AbortSignal.timeout(12000)})
      assert.equal(result.status,200)
      assert.match(result.headers.get('cache-control'),/no-store/)
      const expected=canaries[i]
      assert.deepEqual((await result.json()).data.initial,reps%2?expected:[slug,...expected])
    }))
    report.readBack=cookies.length
  }
  return report
}
