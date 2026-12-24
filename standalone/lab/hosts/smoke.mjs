// Only development engines. Launch existing tests against prebuilt files.
// Keep incomplete runs for inspection, never overwrite a previous label.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {copyFileSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {join,relative} from 'node:path'
import {root,digest,json} from '../../../tests/support.mjs'

const labelOK=label=>assert.match(label,/^[a-z0-9-]+$/)
const main=import.meta.filename===process.argv[1]
const suites=[
  ['hello','dynamic-hello','browser',4],
  ['greetings','greetings-full','browser',12],
  ['shop','record-shop','shop',11],
  ['parallel','record-shop','parallel',20]
]
const now=()=>new Date().toISOString()
const inputs=()=>Object.fromEntries(['standalone/lab/hosts/smoke.mjs',
  ...['browser','shop','parallel','helpers','service','stress','https','lifecycle','cache','transport'].map(f=>'standalone/tests/'+f+'.mjs'),
  'tests/support.mjs'].map(f=>[f,digest(join(root,f))]))
const dirFor=label=>join(root,'standalone/evidence/bench',label)
const stressFor=engine=>engine==='apple'?['cache','https','transport']:['cache','https','transport','lifecycle']
function lifecycle(){
  const code=readFileSync(join(root,'standalone/tests/lifecycle.mjs'),'utf8')
  assert.equal(code.split('/Blood .*QuickJS-NG/').length,2)
  // Adapt only the version check and module paths in this private test.
  return code.replaceAll(" from './"," from '../../../standalone/tests/")
    .replace('/Blood .*QuickJS-NG/','/Blood .*V8 15[.]8[.]62[.]23-rusty LAB ONLY/')
}
const sha=t=>createHash('sha256').update(t).digest('hex')
async function run(label,name){
  labelOK(label);labelOK(name)
  const dir=dirFor(label)
  const folder=join(root,'.work/standalone/lab-'+name)
  const build=json(join(folder,'build.json'))
  assert.equal(build.label,name)
  assert.equal(build.target,'darwin-arm64')
  assert(['apple','v8','v8-batch'].includes(build.engine))
  for(const [key,id] of Object.entries(build.source))assert.equal(digest(join(root,key)),id,key)
  mkdirSync(dir)
  const data={label,started:now(),engine:build.engine,inputs:inputs(),commands:[],passed:false}
  const save=()=>writeFileSync(join(dir,'cases.json'),JSON.stringify(data,null,2)+'\n')
  copyFileSync(join(folder,'build.json'),join(dir,'build.json'))
  try{
    for(const [k,app,driver] of suites){
      const binary=relative(root,join(folder,'service',app))
      assert.equal(digest(join(root,binary)),build.apps[app].sha256)
      const path=relative(root,join(dir,k+'.json'))
      const command=['standalone/tests/'+driver+'.mjs',...k==='parallel'?[binary,path]:
        [...k==='hello'?['--hello']:[],'--binary',binary,'--out',path]]
      data.commands.push(command)
      save()
      execFileSync(process.execPath,command,{cwd:root,stdio:'inherit',timeout:240000})
    }
    const stress=relative(root,join(folder,'service/stress'))
    assert.equal(digest(join(root,stress)),build.apps.stress.sha256)
    for(const test of stressFor(build.engine)){
      const output=relative(root,join(dir,test+'.json'))
      let script='standalone/tests/'+test+'.mjs'
      if(test==='lifecycle'){
        script=relative(root,join(folder,'lifecycle-'+label+'.mjs'))
        writeFileSync(join(root,script),lifecycle(),{flag:'wx'})
        data.lifecycle=sha(lifecycle())
      }
      const command=[script,'--binary='+stress,'--out='+output]
      data.commands.push(command)
      save()
      execFileSync(process.execPath,command,{cwd:root,stdio:'inherit',timeout:180000})
    }
    data.passed=true
  }finally{
    data.finished=now()
    save()
  }
}

export function auditSmoke(label,read){
  labelOK(label)
  const load=file=>read('bench/'+label+'/'+file)
  const data=load('cases'),build=load('build')
  assert(data.passed && data.started<data.finished)
  assert.equal(data.label,label)
  assert.equal(data.engine,build.engine)
  assert.equal(data.commands.length,suites.length+stressFor(build.engine).length)
  assert.deepEqual(data.inputs,inputs())
  assert(['v8','v8-batch','apple'].includes(build.engine))
  for(const [key,id] of Object.entries(build.source))if(!key.startsWith('.work/'))
    assert.equal(digest(join(root,key)),id,key)
  let end=data.started
  for(const [i,[kind,app,driver,count]] of suites.entries()){
    const test=load(kind)
    assert(test.passed && test.started>=end && test.finished>test.started && test.finished<=data.finished)
    end=test.finished
    assert.equal(data.commands[i][0],'standalone/tests/'+driver+'.mjs')
    assert(data.commands[i].includes('.work/standalone/lab-'+build.label+'/service/'+app))
    assert.equal(test.platform,'darwin');assert.equal(test.arch,'arm64')
    assert.equal(build.apps[app].original,digest(join(root,'standalone/artifacts/final/darwin-arm64',app)))
    if(kind==='parallel'){
      assert.equal(test.sha256,build.apps[app].sha256)
      assert.equal(test.rounds,count)
      assert.equal(test.workers,8)
      assert.equal(test.requests,count*64)
    }else{
      assert.equal(test.checks.length,count)
      assert.equal(test.driverSha256,data.inputs['standalone/tests/'+driver+'.mjs'])
      assert.equal(test.supportSha256,data.inputs['tests/support.mjs'])
      assert.equal(test.helpersSha256,data.inputs['standalone/tests/helpers.mjs'])
      assert.equal(test.binarySha256,build.apps[app].sha256)
    }
  }
  assert.equal(build.target,'darwin-arm64')
  assert.equal(build.apps.stress.original,digest(join(root,'standalone/artifacts/final/darwin-arm64/stress')))
  for(const [i,kind] of stressFor(build.engine).entries()){
    const test=load(kind),reference=read('verify-final/'+kind)
    assert(test.at>=end && test.at<data.finished)
    end=test.at
    assert.equal(test.sha256,build.apps.stress.sha256)
    assert.deepEqual(test.cases,reference.cases)
    if(kind==='lifecycle')assert.equal(data.lifecycle,sha(lifecycle()))
    const cmd=data.commands[suites.length+i]
    assert(cmd.includes('--binary=.work/standalone/lab-'+build.label+'/service/stress'))
  }
  return build
}
if(main){
  const [label,name]=process.argv.slice(2)
  if(name!=='--check')await run(label,name)
  const build=auditSmoke(label,k=>json(join(root,'standalone/evidence',k+'.json')))
  console.log('Verified browser and parallel checks for',build.label,build.name)
}
