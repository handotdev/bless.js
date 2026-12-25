import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
try{
 const page=await browser.newPage()
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.goto(pathToFileURL(resolve(process.argv[2],'Report.html')).href)
 assert.deepEqual(errors,[])
 for(const width of [1240,390]){
  await page.setViewportSize({width,height:850})
  await page.screenshot({path:resolve(process.argv[3],width+'.png')})
  assert.equal(await page.locator('#browser tbody tr').count(),6)
  const tested=await page.evaluate(()=>{
   const get=id=>document.getElementById(id)
   const pick=(key,value)=>{get(key).value=value;get(key).dispatchEvent(new Event('change'))}
   let n=0
   for(const work of Array.from(get('lane').options)){
    pick('lane',work.value)
    for(const metric of Array.from(get('metric').options).filter(o=>!o.disabled)){
     pick('metric',metric.value)
     for(const arm of Array.from(get('arm').options)){
      pick('arm',arm.value)
      for(const peer of Array.from(get('peer').options)){
       pick('peer',peer.value)
       if(arm.value===peer.value||get('bars').childElementCount!==6||
           get('pairs').querySelectorAll('tbody tr').length!==12||
           /NaN|undefined|Infinity/.test(get('gain').textContent+get('interval').textContent+get('all').textContent))throw Error('Invalid report state')
       n++
      }
     }
    }
   }
   if(document.documentElement.scrollWidth>innerWidth)throw Error('Horizontal overflow')
   pick('arm','standalone');pick('peer','next');pick('lane','ssr32');pick('metric','p50')
   return n
  })
  assert.equal(tested,410)
  console.log(width,tested,'views checked')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
