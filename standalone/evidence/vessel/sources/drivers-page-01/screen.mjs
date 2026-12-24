// Open the generated file directly in Chrome. Verify relative file links,
// keyboard controls and the absence of requests to a running web app.
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import {root,evidence,stamp,make,label,save,print,digest,files,text,json} from '../../vessel/shared.mjs'
import {output,render,data} from './page.mjs'

const widths=[1360,390,320]
const [arg,mode]=process.argv.slice(2)
const tag=label(arg)
const dir=join(evidence,'charts',tag)
const d=data()
const source=pathToFileURL(output).href
const report=join(dir,'receipt.json')
const sourceFiles=[output,import.meta.filename,join(import.meta.dirname,'page.mjs'),output+'.in']
const identity=()=>({
  hashes:Object.fromEntries(sourceFiles.map(f=>[f.slice(root.length+1),digest(f)])),
  runs:[d.mac.summary,d.linux.summary],
  axe:json(join(root,'node_modules/axe-core/package.json')).version
})
const percent=x=>Math.abs(x-1)<.0005?'0.0%':(x>1?'+':'−')+(Math.abs(x-1)*100).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})+'%'
const number=s=>Number(s.replaceAll(',',''))
const expected=widths.flatMap(width=>['mac','linux'].flatMap(os=>
  Object.keys(d[os].panels).flatMap(work=>Object.keys(d.metrics).flatMap(metric=>
    ['four','one'].map(sort=>[width,os,work,metric,sort])))))
const checks=widths.flatMap(width=>['mac','linux'].flatMap(os=>Object.entries(d[os].panels).flatMap(
  ([work,arms])=>Object.keys(arms).map(arm=>[width,os,work,arm,d[os].first.length]))))
const snapshots=widths.flatMap(width=>['mac','linux'].map(os=>os+'-'+width+'.png'))
function shot(name,width){
  const file=join(dir,name)
  const image=readFileSync(file)
  assert.equal(image.subarray(0,8).toString('hex'),'89504e470d0a1a0a')
  assert.equal(image.readUInt32BE(16),width)
  assert.equal(image.readUInt32BE(20),1000)
  return digest(file)
}
async function collect(){
  make(dir)
  const r={tag,started:stamp(),...identity(),problems:[],views:[],pairs:[],images:{},passed:false}
  const b=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking']})
  try{
    r.chrome=b.version()
    const axe=readFileSync(join(root,'node_modules/axe-core/axe.min.js'),'utf8')
    for(const width of widths){
      const p=await b.newPage({viewport:{width,height:1000}})
      p.setDefaultTimeout(6000)
      p.on('request',q=>{if(!q.url().startsWith(source)&&!q.url().startsWith('data:'))r.problems.push(q.url())})
      p.on('pageerror',e=>r.problems.push(e.message))
      p.on('console',m=>{if(m.type()==='error')r.problems.push(m.text().slice(0,150))})
      await p.goto(source+'#mac/json/rate/vessel/four')
      await p.evaluate(()=>document.fonts.ready)
      await p.addScriptTag({content:axe})
      for(const os of ['mac','linux']){
        const meta=d[os]
        await p.locator('#'+os).focus()
        await p.keyboard.press('Enter')
        assert.equal(await p.locator('#'+os).getAttribute('aria-pressed'),'true')
        const choose=async(id,value)=>{
          if(await p.locator('#'+id).inputValue()!==value)await p.selectOption('#'+id,value)
        }
        await choose('work',os==='mac'?'json':'ssr')
        await choose('metric','rate')
        await choose('server','vessel')
        await choose('sort','four')
        if(await p.locator('#list').evaluate(e=>e.open))await p.locator('summary').first().click()
        await p.evaluate(()=>window.scrollTo(0,0))
        const name=os+'-'+width+'.png'
        await p.screenshot({path:join(dir,name)})
        r.images[name]=shot(name,width)
        const links=await p.locator('a').evaluateAll(nodes=>nodes.map(a=>a.href))
        for(const path of links)if(path.startsWith('file:'))assert(existsSync(fileURLToPath(path)),path)
        assert(links.some(href=>href.includes(meta.tag+'/summary.json')))
        await p.locator('#list summary').click()
        const issues=await p.evaluate(async()=>(await axe.run(document)).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))
        if(issues.length)r.problems.push({width,os,issues})
        for(const [work,arms] of Object.entries(meta.panels)){
          await choose('work',work)
          for(const [metric,[,unit,digits,direction]] of Object.entries(d.metrics)){
            await choose('metric',metric)
            const tol=.50001*10**-digits
            for(const sort of ['four','one']){
              await choose('sort',sort)
              const screen=await p.evaluate(()=>({
                items:Array.from(document.querySelectorAll('.row'),e=>[
                  e.querySelector('.name').textContent,
                  ...Array.from(e.querySelectorAll('.num'),c=>c.lastChild.textContent),
                  ...Array.from(e.querySelectorAll('.bars span'),c=>parseFloat(c.style.width))
                ]),
                overflow:document.documentElement.scrollWidth-window.innerWidth
              }))
              const rows=Object.keys(arms).sort((a,b)=>(direction===-1?1:-1)*(arms[a][metric][sort]-arms[b][metric][sort]))
              assert.equal(screen.items.length,rows.length)
              const max=Math.max(...rows.flatMap(id=>[arms[id][metric].one,arms[id][metric].four]))
              assert((await p.locator('#title').textContent()).includes(unit))
              assert.equal(screen.overflow,0,[width,os,work,metric,sort].join('/'))
              for(const [i,id] of rows.entries()){
                const [name,a,b,delta,barA,barB]=screen.items[i],m=arms[id][metric]
                assert.equal(name,d.names[id])
                assert.equal(delta,percent(m.relative))
                assert(Math.abs(number(a)-m.one)<tol&&Math.abs(number(b)-m.four)<tol)
                assert(Math.abs(barA-100*m.one/max)<.0002&&Math.abs(barB-100*m.four/max)<.0002)
              }
              r.views.push([width,os,work,metric,sort])
            }
          }
          await choose('metric','rate')
          for(const id of Object.keys(arms)){
            await choose('server',id)
            const rows=await p.locator('#body tr').evaluateAll(rows=>rows.map(tr=>Array.from(tr.cells,c=>c.innerText)))
            assert.equal(rows.length,meta.first.length)
            const [v,f]=arms[id].rate.values
            for(const [i,[index,driver,a,b,delta]] of rows.entries()){
              assert.equal(+index,i+1)
              assert.equal(driver,meta.first[i]===1?'1 driver':'4 drivers')
              assert(Math.abs(number(a)-v[i])<.50001&&Math.abs(number(b)-f[i])<.50001)
              assert.equal(delta,percent(f[i]/v[i]))
            }
            assert((await p.locator('#compare').innerText()).includes(d.names[id]))
            assert.equal(new URL(p.url()).hash,'#'+[os,work,'rate',id,'one'].join('/'))
            r.pairs.push([width,os,work,id,rows.length])
          }
        }
      }
      await p.goto(source+'#method')
      await p.selectOption('#metric','p95')
      assert(new URL(p.url()).hash.includes('/p95/'))
      await p.reload()
      assert.equal(await p.locator('#metric').inputValue(),'p95')
      await p.goto(source+'#linux/wave/cpu/two/four')
      await p.waitForFunction(()=>document.querySelector('#work').value==='static')
      assert.equal(await p.locator('#server').inputValue(),'two')
      await p.close()
    }
    assert.deepEqual(r.problems,[])
    r.passed=true
  }catch(e){
    r.failure=e.stack
    throw e
  }finally{
    await b.close()
    r.ended=stamp()
    save(report,print(r))
  }
}
assert.equal(render(d),text(output))
if(!mode)await collect()
else assert.equal(mode,'--check')
const result=json(report)
assert(result.passed&&result.ended>result.started)
assert.equal(result.tag,tag)
assert.deepEqual(result.problems,[])
for(const [key,value] of Object.entries(identity()))assert.deepEqual(result[key],value)
assert.deepEqual(result.views,expected)
assert.deepEqual(result.pairs,checks)
assert.deepEqual(files(dir),['receipt.json',...snapshots].sort())
for(const name of snapshots)assert.equal(result.images[name],shot(name,Number(name.split('-')[1].split('.')[0])))
console.log('Verified',result.views.length,'chart settings,',result.pairs.reduce((a,x)=>a+x[4],0),'pair rows and',snapshots.length,'screens.')
