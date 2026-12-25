import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compiler } from '../packages/blessjs/src/build.mjs'
import { bundle } from '../packages/blessjs/src/standalone/bundle.mjs'
import { root, text } from './support.mjs'

test('standalone links the form and isolated React renderers only when used',async t=>{
  mkdirSync(join(root,'.work'),{recursive:true})
  const app=mkdtempSync(join(root,'.work/feature-link-'))
  t.after(()=>rmSync(app,{recursive:true,force:true}))
  mkdirSync(join(app,'app'))
  writeFileSync(join(app,'tsconfig.json'),text('tests/fixture/tsconfig.json'))
  const build=compiler(app,join(app,'.bless/build'))
  t.after(()=>build.dispose())
  for(const forms of [false,true]) for(const islands of [false,true]) {
    writeFileSync(join(app,'app/page.tsx'),[
      forms?'export function action(){}':'',
      islands?'import {useState} from "react";function Vote(){const [v]=useState(0);return <button>{v}</button>}':'',
      'export default function Page(){return <main><h1>News</h1>',
      islands?'<aside><Vote/></aside>':'',
      forms?'<form method="post"><button>Save</button></form>':'',
      '</main>}'
    ].join('\n'))
    const manifest=await build.run()
    assert.equal(!!manifest.routes[0].browser.islands,islands)
    assert.equal(!!manifest.routes[0].browser.action,forms)
    const {inputs,source}=await bundle(app,manifest)
    const included=file=>inputs.some(item=>item.path.endsWith('/src/'+file+'.mjs') && item.bytes>0)
    assert.equal(included('action'),forms,'action renderer')
    assert.equal(included('widget-server'),islands,'island renderer')
    assert.equal(source.includes('An action redirect must stay on the same origin'),forms)
    assert.equal(source.includes('The page no longer matches its compiled interactive components'),islands)
  }
})
