import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { compiler } from '../packages/blessjs/src/build.mjs'
import { parsePage } from '../packages/blessjs/src/split.mjs'
import { possibleWidget } from '../packages/blessjs/src/static-view.mjs'
import { contentPlan } from '../packages/blessjs/src/widget-plan.mjs'
import { root } from './support.mjs'

const row = 'function Item({name}) {return <li>{name}</li>}'
const list = 'export default function List({data}) {return <ul>{data.map(x=><Item name={x.name} key={x.id}/>)}</ul>}'
const plan = (items,view=list,layout=false) => contentPlan(parsePage(items+'\n'+view,'page.tsx'),{loader:true},layout)

test('schedule only possible JSX hosts before the browser graph starts',()=>{
  assert(!possibleWidget('export default function Page({data}:PageProps<typeof load>){return <View data={data}/>}'))
  assert(!possibleWidget('const sectionName="<sectionish>";const x=<View/>'))
  for (const tag of ['article','aside','div','figure','footer','header','li','main','nav','section'])
    assert(possibleWidget('<'+tag+' className="slot"><Counter/></'+tag+'>'),tag)
})

test('prove ordinary JSX functions without treating arbitrary React components as HTML',()=>{
  assert(plan(row))
  assert(plan('function Item({name}) { return <li>{name.trim().toLowerCase()}</li> }'))
  assert(plan('const Item = props => <li>{props.name}</li>'))
  assert(plan('function Name({label}){return <span>{label}</span>}\n'+row.replace('{name}</li>','<Name label={name}/></li>')))
  assert(plan(row,'export default ()=> <Item name="New"/>'))
  assert(plan('function Logo(){return <span>Logo</span>}',
    'export default ({children})=><main><Logo/>{children}</main>',true))
  for (const item of [
    row.replace('return','useEffect(run);return'), row.replace('{name}</li>','{window.name}</li>'),
    row.replace('li>','li onClick={run}>'),row.replace('{name})','{name=load()})'),
    row.replace('return','const value=change();return'), row.replace('<li>{name}</li>','<Item name={name}/>'),
    'function Item(){return <Other/>} function Other(){return <Item/>}',
    'const Item=memo(props=><li>{props.name}</li>)','"use client";'+row, '/* @jsx jsx */'+row,
    'import "./track";'+row, 'globalThis.open=true;'+row, 'export const color=window.matchMedia();'+row
  ]) assert(!plan(item),item)
  for (const jsx of [
    '<Item onClick={handle}/>','<Item {...data}/>','<Item name={title()}/>','<Unknown/>',
    '{data.map(Item=><Item/>)}','<Item>{data.render()}</Item>'
  ]) assert(!plan(row,'export default ({data})=><main>'+jsx+'</main>'),jsx)
  assert(!plan('function Shell({children}){return <li>{children}</li>}',
    'export default ({children})=><Shell>{children}</Shell>',true))
})

test('resolve identical component names per route and verify transitive imports on every rebuild',async t=>{
  mkdirSync(join(root,'.work'),{recursive:true})
  const dir=mkdtempSync(join(root,'.work/content-'))
  t.after(()=>rmSync(dir,{recursive:true,force:true}))
  const put=(file,code)=>{
    const path=join(dir,'app',file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,code)
  }
  const source='import {Row as Item} from "./row";export function load(){return []}\n'+list
  for(const name of ['good','interactive','effects','cycle','incorrect','shared']) put(name+'/page.tsx',source)
  const present='import Label from "./label"; export function Row({name}) {return <li><Label text={name}/></li>}'
  const label='export default function Label({text}) {return <span>{text}</span>}'
  put('good/row.tsx',present)
  put('good/label.tsx','import "./label.css";'+label)
  put('good/label.css','span {color: navy}')
  put('good/layout.tsx','import Logo from "./logo";export default ({children})=><section><Logo/>{children}</section>')
  put('good/logo.tsx','export default ()=> <h1>Records</h1>')
  put('interactive/row.tsx',present)
  put('interactive/label.tsx','import {useState} from "react";'+label.replace('return','useState(0);return'))
  put('effects/row.tsx',present)
  put('effects/label.tsx','globalThis.enabled=true;'+label)
  put('cycle/row.tsx',present)
  put('cycle/label.tsx','import {Row} from "./row";'+label.replace('<span>{text}</span>','<Row name={text}/>'))
  put('incorrect/row.tsx','export const Row = ()=><button onClick={()=>alert(1)}/> ')
  put('shared/row.tsx',present.replace('./label','../good/label'))
  put('page.tsx',row+'\nexport function load(){return []}\n'+list)
  const build=compiler(dir,join(dir,'.bless/build'))
  t.after(()=>build.dispose())
  const check=async paths=>{
    const manifest=await build.run()
    const plain=manifest.routes.filter(r=>!r.js.length)
    assert.deepEqual(plain.map(r=>r.pattern).sort(),paths)
    assert(plain.every(r=>r.delivery.mode==='html'))
    assert(manifest.routes.every(r=>r.browser.modules.length))
    return manifest
  }
  const before=await check(['/','/good','/shared'])
  assert(before.routes.find(r=>r.pattern==='/good').browser.css.length>0)
  put('good/label.tsx','"use client";'+label)
  await check(['/'])
  put('good/label.tsx',label)
  put('good/logo.tsx','export default ()=> <h1 onClick={()=>alert(1)}>Records</h1>')
  await check(['/','/shared'])
})
