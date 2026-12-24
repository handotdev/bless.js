// Use the original dev comparison's cold browser, counter, visible edit,
// navigation, state and no-reload checks. The observer is the stock one.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {spread} from '../../../bench/report.mjs'
import {round,stats} from '../../../bench/http.mjs'
import {evidence} from '../../frameworks/collect.mjs'
import {label,json,save,text,digest,hash,root,replace,print,artifacts,path} from '../../vessel/shared.mjs'
import {modify} from './stamps.mjs'

const main=join(root,'standalone/frameworks/dev.mjs')
const stamps=join(import.meta.dirname,'stamps.mjs')
const manifest=join(artifacts,'packages/manifest.json')
const tracked=[import.meta.filename,stamps,manifest]
function config(mode){
  const [rounds,edits,pages]={test:[1,4,100],study:[18,10,100],large:[12,10,1000]}[mode]
  return {mode,rounds,edits,pages,arms:['vessel','prior','node']}
}
function script(){
  let input=text(main).replace(/from '([.][^']+)'/g,(_,f)=>"from '"+new URL(f,pathToFileURL(main)).href+"'")
    .replaceAll('import.meta.filename',JSON.stringify(main))
  input=replace(input,/const config=mode=>[^]*?(?=const group=id)/,[config.toString(),
    "import {install} from '"+pathToFileURL(stamps).href+"'",''].join('\n'))
  input=replace(input,'for(const file of [','for(const file of ['+tracked.map(f=>JSON.stringify(f)).join(',')+',')
  input=replace(input,'    r.inputs[id]=input','    input.instrumented=install(dir,id,evidence(r.tag))\n    r.inputs[id]=input')
  input=replace(input,'(log+chunk).slice(-7500)','(log+chunk).slice(-128000)')
  input=replace(input,'value.log=log.slice(-1300)','value.log=log.slice(-128000)')
  return input+'\nexport {collect,audit}\n'
}
function durations(list,caseName){
  const group={}
  let prev=0
  for(const [key,v] of list){
    assert(/^[a-z]+$/.test(key)&&!(key in group))
    assert(Number.isFinite(v)&&v>=prev)
    group[key]=round(v-prev)
    prev=v
  }
  assert.equal(list.at(-1)[0],caseName)
  const start=caseName==='ready'
  const init=['entry','cli','setup','imports']
  const build=['start','plan',...('bootstrap' in group?['bootstrap']:[]),'contexts','bundle','memory','routes','index','assets','manifest','publish','table']
  assert.deepEqual(Object.keys(group),start?[...init,...build,'runtime','socket','listener','watch','ready']:[...build,'install',caseName])
  if(start)assert('bootstrap' in group)
  if(!start)delete group.start
  group.bootstrap??=0
  const sum=keys=>round(keys.reduce((acc,k)=>acc+group[k],0))
  group.total=round(prev-(start?0:list[0][1]))
  group.compiler=sum(['plan','bootstrap','contexts','bundle'])
  group.describe=sum(['memory','routes','index','assets','manifest'])
  group.refresh=start?sum(['publish','table','runtime','socket','listener','watch','ready']):sum(['publish','table','install',caseName])
  return group
}

export function phases(b,test){
  const rows=[...b.log.matchAll(/^dev-phases (.*)$/gm)].map(m=>JSON.parse(m[1]))
  const boot=durations(rows.shift(),'ready')
  boot.observed=b.ready
  boot.outside=round(b.ready-boot.total)
  boot.firstClick=b.click
  boot.hydrate=round(b.click-b.ready)
  assert(boot.observed>0&&boot.hydrate>0)
  const activated=[],edits=[]
  for(const row of rows){
    const kind=row.at(-1)[0]
    assert(['edit','activate'].includes(kind))
    const list=kind==='edit'?edits:activated
    list.push(durations(row,kind))
  }
  assert(edits.length>=test.edits)
  assert.equal(edits.length,(b.log.match(/Updated in [0-9]+ ms/g)??[]).length)
  assert(activated.length>0)
  return {boot,edits,activated}
}
const summary=values=>({...spread(values),...stats(values),mean:round(values.reduce((a,b)=>a+b,0)/values.length)})
function aggregate(group){
  assert(group.length>0)
  return Object.fromEntries(Object.keys(group[0]).map(k=>{
    const v=group.map(x=>x[k])
    assert(v.every(Number.isFinite),k)
    return [k,summary(v)]
  }))
}

function evaluate(tag,s){
  const dir=evidence(tag),r=json(join(dir,'run.json'))
  for(const f of tracked)assert.equal(r.source[path(f)],digest(f))
  assert.equal(r.pack,'local')
  assert.equal(r.inputs.vessel.archive,json(manifest).framework.sha256)
  assert.deepEqual(r.test,config(s.test.mode))
  for(const [arm,input] of Object.entries(r.inputs)){
    const expected=arm==='vessel'?json(manifest).framework.members:null
    assert.equal(Object.keys(input.instrumented).length,4)
    for(const [f,identity] of Object.entries(input.instrumented)){
      assert(/^(bin\/(vessel|bless)|src\/(dev|serve|build))\.mjs$/.test(f))
      const file=join(dir,'sources',arm,f+'.txt')
      assert.equal(digest(file),identity.original)
      if(expected)assert.equal(identity.original,expected[f])
      else if(input.baseline.inputs[f.slice(4)])assert.equal(identity.original,input.baseline.inputs[f.slice(4)])
      assert.equal(hash(modify(f,text(file))),identity.modified)
    }
  }
  const breakdown=r.test.arms.map(arm=>{
    const visits=r.rows.filter(b=>b.arm===arm).map(b=>phases(b,r.test))
    const launch=aggregate(visits.map(b=>b.boot))
    const active=aggregate(visits.flatMap(b=>b.activated))
    const builds=aggregate(visits.flatMap(b=>b.edits))
    assert.equal(launch.observed.median,s.rows.find(t=>t.arm===arm).ready.median)
    return {arm,launch,active,builds}
  })
  return {...s,breakdown}
}

export async function run(tag,mode){
  const dir=mkdtempSync(join(tmpdir(),'vessel-development-'))
  try{
    const {collect,audit}=await import(pathToFileURL(save(join(dir,'study.mjs'),script())))
    if(!['--check','--score'].includes(mode))await collect(tag,'local',mode)
    const s=evaluate(tag,audit(tag)),out=join(evidence(tag),'summary.json')
    if(mode!=='--check')save(out,print(s))
    assert.deepEqual(json(out),s)
    console.log('Verified',s.edits,'edits and',s.test.arms.length*s.test.rounds,'launches.')
    for(const {arm,launch,builds} of s.breakdown)console.log(arm,launch.observed.median,builds.total.median,builds.total.n)
    return s
  }finally{rmSync(dir,{recursive:true,force:true})}
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode]=process.argv.slice(2)
  if(tag==='--source')console.log(hash(script()))
  else await run(label(tag),mode)
}
