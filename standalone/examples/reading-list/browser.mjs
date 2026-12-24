import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {watchErrors} from '../../../tests/support.mjs'
import {root,digest} from '../../vessel/shared.mjs'
import {list,titles} from './exercise.mjs'

export async function interact(browser,s,width,dir){
  const raw=await browser.newPage({javaScriptEnabled:false})
  try{
    await raw.goto(s.url)
    assert.deepEqual(await raw.locator('.book').allTextContents(),titles)
    assert.equal(await raw.locator('.remove svg').count(),3)
  }finally{await raw.close()}
  const p=await browser.newPage({viewport:{width,height:850}})
  p.setDefaultTimeout(9000)
  const errors=watchErrors(p),docs=[],requests=[]
  p.on('request',r=>{
    if(!r.url().startsWith(s.url+'/')&&r.url()!==s.url)errors.push('Unexpected origin')
    if(r.resourceType()==='document')docs.push(r.url())
    if(r.method()==='POST')requests.push(new URL(r.url()).pathname)
  })
  try{
    await p.goto(s.url)
    await p.evaluate(()=>document.fonts.ready)
    const button=name=>p.getByRole('button',{name,exact:true})
    const book=title=>button('Finished '+title)
    const filter=name=>button(name).click()
    const input=p.getByRole('textbox',{name:'Book title'})
    const state=async count=>p.waitForFunction(n=>document.querySelectorAll('.book').length===n&&
      document.querySelector('ul')?.getAttribute('aria-busy')==='false',count)
    const toggle=book(titles[0])
    await toggle.focus()
    await p.keyboard.press('Enter')
    await p.waitForFunction(()=>document.querySelector('.book')?.getAttribute('aria-pressed')==='true')
    await filter('Finished')
    await state(1)
    await filter('To read')
    await state(2)
    await filter('All')
    await state(3)
    const shot=join(dir,width+'.png')
    await p.screenshot({path:shot})
    const axe=readFileSync(join(root,'node_modules/axe-core/axe.min.js'),'utf8')
    await p.addScriptTag({content:axe})
    const issues=await p.evaluate(async()=>(await axe.run(document)).violations.map(v=>[v.id,v.nodes.map(n=>n.target)]))
    assert.deepEqual(issues,[])
    await toggle.click()
    await p.waitForFunction(()=>document.querySelector('.book')?.getAttribute('aria-pressed')==='false')
    const extra='雨 • '+'Z'.repeat(92)
    await input.fill(extra)
    await input.press('Enter')
    await state(4)
    assert.equal(await input.inputValue(),'')
    const overflow=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
    assert.equal(overflow,0)
    assert.equal((await list(s)).at(-1).title,extra)
    await button('Remove '+extra).click()
    await state(3)
    assert.equal(docs.length,1)
    assert.deepEqual(requests,Array(4).fill('/api/books'))
    const rows=await list(s)
    assert.deepEqual(rows.map(b=>b.title),titles)
    assert(rows.every(b=>!b.finished))
    await p.reload()
    await state(3)
    assert.equal(docs.length,2)
    assert.deepEqual(errors,[])
    return {width,docs:docs.length,posts:requests.length,jsDisabled:3,svg:3,errors,issues,overflow,shot:digest(shot)}
  }finally{await p.close()}
}
