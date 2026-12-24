// The build driver and the compatibility controls all start with a freshly
// unpacked create-vessel. No linking to this workspace or ancestor installs.
import assert from 'node:assert/strict'
import {dirname,join} from 'node:path'
import {writeFileSync,realpathSync,existsSync,renameSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {root,here,make,files,copy,save,text,json,print,hash,digest} from './shared.mjs'
import {create} from './create.mjs'
import {landing} from './site.mjs'
import {prepare as stress} from '../tests/stress.mjs'

export const apps=['starter','dynamic-hello','greetings-full','record-shop','stress','landing','label-maker','crate']
const zod='sha512-iIvwyDnebKYpww2ta0DjaNOL8RnVLmPMhgWyOzlW9y0EIIxv5gl+H6Y0ONpt83HqjGqkk78uWp6xWtpxzZdPbw=='
export const command=(cwd,env,cmd,...args)=>execFileSync(cmd,args,{cwd,env,timeout:240000,maxBuffer:16<<20,encoding:'utf8'})
export function inputs(app){
  const rows={}
  for(const p of files(app,f=>['node_modules','dist','.vessel','.git','.data'].includes(f)))rows[p]=digest(join(app,p))
  return {sha256:hash(JSON.stringify(rows)),rows}
}
export function freshProject(packages,parent,name){
  for(let d=realpathSync(parent);;d=dirname(d)){
    assert(!existsSync(join(d,'node_modules')),'Parent node_modules at '+d)
    if(d===dirname(d))break
  }
  const app=join(parent,name)
  const {framework}=json(join(packages,'manifest.json'))
  assert(!existsSync(app))
  assert.equal(create(packages,[name,'--offline'],{cwd:parent}),0)
  assert.equal(digest(join(app,'vendor/vesseljs.tgz')),framework.sha256)
  assert.equal(realpathSync(join(app,'node_modules/vesseljs')),join(app,'node_modules/vesseljs'))
  for(const p of ['bin/vessel.mjs','src/build.mjs','src/standalone/package.mjs']){
    assert.equal(digest(join(app,'node_modules/vesseljs',p)),framework.members[p])
  }
  return app
}
export function install(packages,parent,name,env,log=x=>x){
  assert(apps.includes(name))
  const t=performance.now()
  const app=freshProject(packages,parent,name)
  const installMs=Math.round(performance.now()-t)
  const fresh=make(join(parent,'template-'+name))
  if(name==='crate'){
    copy(log(join(here,'starter/crate.tsx')),join(app,'app/crate/page.tsx'))
  }else if(name!=='starter'){
    for(const dir of ['app','lib','public','tsconfig.json']){
      if(existsSync(join(app,dir)))renameSync(join(app,dir),join(fresh,dir))
    }
    if(name==='landing'){
      landing(app,packages,log)
    }else{
      let source=join(parent,'inputs-'+name)
      if(name==='record-shop')source=join(root,'examples/shop')
      else if(name==='label-maker'){
        source=join(root,'standalone/examples/label-maker')
        command(app,env,'npm','install','--offline','--ignore-scripts','--no-audit','--no-fund','--save-exact','zod@4.6.0')
        const lib=json(join(app,'package-lock.json')).packages['node_modules/zod']
        assert.equal(lib.version,'4.6.0')
        assert.equal(lib.integrity,zod)
        assert.equal(lib.license,'MIT')
      }else if(name==='stress'){
        log(join(root,'standalone/tests/stress.mjs'))
        stress(source)
      }else{
        command(root,env,process.execPath,log(join(root,'standalone/tests/browser.mjs')),'--prepare='+source,
          ...name==='dynamic-hello'?['--hello']:[])
      }
      const original=f=>source.startsWith(root+'/')?log(f):f
      for(const p of ['app','lib','public']){
        const folder=join(source,p)
        if(!existsSync(folder))continue
        mkdirSync(join(app,p),{recursive:true})
        for(const f of files(folder)){
          const input=original(join(folder,f)),dest=join(app,p,f)
          if(!/\.tsx?$/.test(f)){copy(input,dest);continue}
          // Restrict changes to module specifiers and public app branding.
          let file=text(input).replaceAll(/(['"])blessjs(?=['"/])/g,'$1vesseljs')
          if(name==='record-shop'&&f==='catalog.server.ts'){
            assert(file.includes('process.env.BLESS_SHOP_DB ??'))
            file=file.replace('process.env.BLESS_SHOP_DB ??','process.env.VESSEL_SHOP_DB ?? process.env.BLESS_SHOP_DB ??')
          }
          if(name==='label-maker')file=file.replaceAll('Bless Records','Vessel Records')
          save(dest,file)
        }
      }
      copy(name==='label-maker'?join(fresh,'tsconfig.json'):original(join(source,'tsconfig.json')),join(app,'tsconfig.json'))
      if(name==='greetings-full'){
        for(const path of ['package.json','package-lock.json']){
          const obj=json(join(app,path))
          for(const [dep,expected] of Object.entries({jsesc:'3.1.0',ms:'2.1.3'})){
            assert.equal(json(join(app,'node_modules',dep,'package.json')).version,expected)
            ;(obj.packages?.['']??obj).dependencies[dep]=expected
          }
          writeFileSync(join(app,path),print(obj))
        }
      }
    }
  }
  const source=inputs(app)
  return {app,source,installMs,prepareMs:Math.round(performance.now()-t)-installMs}
}
