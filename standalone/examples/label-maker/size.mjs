// Compare author-level choices in one generated project. No part of
// this experiment changes the release or affects normal package resolution.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,copyFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {dirname,join} from 'node:path'
import {gzipSync} from 'node:zlib'
import {digest,root,json} from '../../../tests/support.mjs'
import {hash} from '../../tests/helpers.mjs'
import {launch} from '../../tests/service.mjs'
import {checkHTTP} from './http.mjs'
const id=process.argv[2]
assert(id && /^[a-z0-9-]+$/.test(id))
const output=join(root,'standalone/evidence',id+'.json')
const original=json(join(root,'standalone/evidence/label-compact.json'))
const here=import.meta.dirname
const schema='lib/label.server.ts'
const namespace=readFileSync(join(here,schema),'utf8')
const standard=namespace.replace('import * as z','import { z }')
const named=standard.replace('{ z }','{ string, strictObject, enum as side }')
  .replace('z.strictObject','strictObject').replaceAll('z.string','string').replace('z.enum','side')
const mini=named.replace('string, strictObject','string, trim, minLength, maxLength, strictObject')
  .replace('"zod"','"zod/mini"')
  .replace('.trim().min(1, { error: "A printed title cannot be blank." }).max(32)',
    '.check(trim(), minLength(1, { error: "A printed title cannot be blank." }), maxLength(32))')
  .replace('.trim().min(1).max(28)','.check(trim(), minLength(1), maxLength(28))')
const result={started:new Date(),id,source:digest(import.meta.filename),cli:original.framework,rows:[],passed:false}
const save=()=>writeFileSync(output,JSON.stringify(result,null,2)+'\n')
writeFileSync(output,'',{flag:'wx'})
const temp=mkdtempSync(join(tmpdir(),'label-imports-')),app=join(temp,'label-maker'),home=join(temp,'home')
mkdirSync(home)
const env={PATH:process.env.PATH,HOME:home,LANG:'en_US.UTF-8',npm_config_userconfig:'/dev/null',
  npm_config_cache:join(root,'.work/npm'),npm_config_update_notifier:'false',npm_config_audit:'false'}
const npm=(cwd,...args)=>execFileSync('npm',args,{cwd,env,timeout:120000})
try{
  npm(root,'run','create:standalone','--',app,'--offline')
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),original.framework)
  npm(app,'install','--offline','--ignore-scripts','--no-audit','--no-fund','--save-exact','zod@'+original.dependency.version)
  assert.equal(json(join(app,'package-lock.json')).packages['node_modules/zod'].integrity,original.dependency.integrity)
  for(const file of Object.keys(original.source).filter(p=>p.startsWith('app/')||p.startsWith('lib/'))){
    assert.equal(digest(join(here,file)),original.source[file])
    mkdirSync(dirname(join(app,file)),{recursive:true})
    copyFileSync(join(here,file),join(app,file))
  }
  for(const [name,code] of Object.entries({standard,namespace,named,mini})){
    writeFileSync(join(app,schema),code)
    npm(app,'run','build','--','--standalone')
    const dir=join(app,'.bless/build'),report=json(join(dir,'standalone.json'))
    const exe=join(app,report.output)
    assert.equal(report.sha256,digest(exe))
    const binary=readFileSync(exe)
    if(name==='namespace')assert.equal(report.sha256,original.repeat)
    assert(binary.includes('A printed title cannot be blank.'))
    const manifest=json(join(dir,'manifest.json'))
    const files=manifest.assets.filter(a=>a.kind==='asset').map(a=>[a.path,digest(join(dir,a.file))]).sort()
    const browser=hash(JSON.stringify(files))
    const parts=report.inputs.filter(i=>i.path.startsWith('node_modules/zod/'))
    const locales=parts.filter(i=>i.path.includes('/locales/'))
    const sum=entries=>entries.reduce((total,i)=>total+i.bytes,0)
    const row={name,code,sha256:report.sha256,browser,host:report.hostSha256,bytes:binary.length,
      server:report.sizes.server,modules:parts.length,zod:sum(parts),locales:locales.length,
      localeBytes:sum(locales),gzip6:gzipSync(binary,{level:6}).length}
    assert.equal(row.host,original.builds[0].host)
    assert(files.length>0 && row.zod>0)
    if(result.rows.length)assert.equal(browser,result.rows[0].browser)
    const service=await launch(exe,{cwd:home})
    try{
      row.checks=await checkHTTP(service.url,'standalone')
      assert.deepEqual(row.checks,original.adapters.standalone)
    }finally{await service.stop()}
    result.rows.push(row)
    console.log(name,row.bytes,row.server,row.zod,row.localeBytes,row.gzip6)
    save()
  }
  result.passed=true
}finally{
  result.finished=new Date()
  save()
  rmSync(temp,{recursive:true,force:true})
}
