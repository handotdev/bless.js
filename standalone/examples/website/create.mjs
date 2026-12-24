// Generate a regular editable project. Alter only a new, private staging
// directory. No changes to the frozen landing, release files or live site.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {lstatSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve,dirname,basename} from 'node:path'
import {parseArgs} from 'node:util'
import {landing} from '../../vessel/site.mjs'
import {create} from '../../vessel/create.mjs'
import {artifacts,copy,digest,files,here,json,print,replace,root,save,text} from '../../vessel/shared.mjs'
import {guide,readings,report} from './data.mjs'

const hereSite=import.meta.dirname
const packages=join(artifacts,'packages')
const exists=path=>!!lstatSync(path,{throwIfNoEntry:false})
const usage='node standalone/examples/website/create.mjs [directory] [--offline] [--no-install]'

function compose(app,log){
  const read=f=>text(log(join(hereSite,f)))
  const data=readings(log)
  const {figures,sections}=guide(data)
  for(const f of ['product','site','create','shared'])log(join(here,f+'.mjs'))
  log(import.meta.filename)
  landing(app,packages,log)
  const file=f=>join(app,f)
  const edit=(f,change)=>{
    const before=text(file(f)),after=change(before)
    assert(after!==before&&after.length>0,f)
    writeFileSync(file(f),after)
  }
  edit('public/benchmarks.json',()=>print(data))
  edit('lib/numbers.json',()=>print(figures))
  copy(report,file('public/results.html'))
  copy(log(join(hereSite,'measures.tsx')),file('app/measures.tsx'))
  edit('app/page.tsx',s=>replace(s,'metrics: trials.metrics,',`metrics: trials.metrics.map(({ key, label, detail, rate, numbers, unit, places, link }) => ({
      key, label, detail, rate, numbers, unit, places, link,
    })),`))
  edit('app/landing.css',s=>s+'\n'+read('measures.css'))
  edit('app/benchmarks.tsx',s=>{
    const updated=replace(replace(s,'useState, type CSSProperties','useState'),'import type results from "../public/benchmarks.json"\n','')
    const body=replace(updated,/const columns = [^]+?type Metrics =/,'import { Measures } from "./measures"\n\ntype Metrics =')
    const smaller=replace(body,'type Metrics = typeof results.metrics','type Metrics = import("./measures").Metrics')
    const compared=replace(smaller,'Earlier alpha · Blood with a Node.js renderer.','Median clean build across eight runs, with type checks.')
    const speech=replace(compared,/const finished = [^\n]+/,'const finished = "Vessel took " + vessel.toFixed(3) + " seconds. Next.js took " + next.toFixed(3) + " seconds."')
    return replace(speech,/<section id="table">[^]+?<\/section>/,'<Measures metrics={metrics} table={table} />')
  })
  edit('app/docs/page.tsx',s=>replace(replace(s,'<aside>','<aside aria-label="Documentation chapters">'),
    '<h3>Choose a local server</h3>','<h2 className="local-engine">Choose a local server</h2>'))
  edit('app/paper.css',s=>replace(s,'.documentation h3 {','.documentation .local-engine {'))
  edit('app/ui.tsx',s=>replace(s,'Vessel · Blood</th><th scope="col">Vessel · Node</th><th scope="col">Next.js</th>',
    'Vessel</th><th scope="col">TanStack Start</th><th scope="col">Next.js App</th>'))
  edit('lib/guides.server.ts',s=>{
    const intro=replace(s,'import trials from "./trials.json"\n','')
    const guide=replace(intro,'{ title:"Check the earlier Docker example"',`{ title:"Persist your data", text:[
      "A stateless site only needs the executable and compatible system libraries. For SQLite, use a separate writable directory and keep the database and journal files together.",
      "From the Vessel repository, use the command below to create a minimal Docker context for the shop. The named volume recipe in \`standalone/vessel/CONTAINERS.md\` keeps data across replacements. Give one instance exclusive use of the volume."
    ], examples:[shell("node standalone/vessel/storage.mjs --prepare ./vessel-shop record-shop")] },
    { title:"Check the earlier Docker example"`)
    const body=replace(guide,/  "\/benchmarks":\[[^]+?\n  \],\n/,'  "/benchmarks": '+print(sections).trim()+',\n')
    return replace(body,',\n    trials:path==="/benchmarks"?trials:null','')
  })
  edit('app/[guide]/page.tsx',s=>replace(replace(s,'import { Trials } from "../trials"\n',''),
    '{data.trials && i===1 && <Trials data={data.trials}/>}',
    '{data.results && i===1 && <p><a href="/results.html#http-ssr-32/rate/next">Explore all 17 studies →</a></p>}'))
  edit('app/[guide]/page.tsx',s=>replace(replace(s,'<aside>','<aside aria-label="Guide chapters">'),
    '<div className="guideBar">','<div className="guideBar" role="navigation" aria-label="Guide tools">'))
  const {generator}=json(join(packages,'manifest.json'))
  assert.equal(digest(file('public/'+generator.name)),generator.sha256)
  assert.equal(digest(file('public/results.html')),data.report.sha256)
  assert(!/Earlier alpha|0\.1\.0-alpha|Vessel on Blood/.test(text(file('app/benchmarks.tsx'))))
  return read('Project.md')
}

export function install(target,{offline=false,skip=false,log=f=>f}={}){
  const dir=resolve(target)
  if(exists(dir))throw Error('Choose a new directory. Existing paths stay untouched.')
  const work=mkdtempSync(join(tmpdir(),'vessel-website-'))
  const env={PATH:process.env.PATH,LANG:'en_US.UTF-8',HOME:work,npm_config_cache:join(root,'.work/npm'),
    npm_config_userconfig:join(work,'empty-user'),npm_config_globalconfig:join(work,'empty-global'),
    npm_config_workspaces:'false',npm_config_update_notifier:'false'}
  try{
    const name=basename(dir)
    assert.equal(create(packages,['--no-install','--',name],{cwd:work}),0)
    const seed=join(work,name),pkg=json(join(seed,'package.json'))
    const app=mkdtempSync(join(work,'pages-'))
    const readme=compose(app,log)
    const {framework}=json(join(packages,'manifest.json'))
    assert.equal(digest(join(seed,'vendor/vesseljs.tgz')),framework.sha256)
    mkdirSync(dirname(dir),{recursive:true})
    mkdirSync(dir)
    const omit=new Set(['lib/trials.json','app/trials.tsx','app/trials.module.css'])
    for(const f of files(app))if(!omit.has(f))copy(join(app,f),join(dir,f))
    for(const f of ['.gitignore','package.json','package-lock.json','vendor/vesseljs.tgz'])copy(join(seed,f),join(dir,f))
    save(join(dir,'README.md'),readme.replaceAll('dist/vessel-site','dist/'+pkg.name))
    if(!skip){
      execFileSync('npm',['ci','--no-audit','--no-fund','--ignore-scripts',
        '--registry=https://registry.npmjs.org/',offline?'--offline':'--prefer-offline'],
        {cwd:dir,env,stdio:'inherit',timeout:300000})
    }
    return pkg.name
  }finally{rmSync(work,{recursive:true,force:true})}
}
if(import.meta.filename===process.argv[1]){
  try{
    const {values,positionals}=parseArgs({allowPositionals:true,options:{
      help:{type:'boolean',short:'h'},offline:{type:'boolean'},'no-install':{type:'boolean'}}})
    if(values.help)console.log(usage)
    else{
      if(positionals.length>1||positionals[0]?.trim()==='')throw Error(usage)
      const dir=positionals[0]??'vessel-site'
      install(dir,{offline:values.offline,skip:values['no-install']})
      console.log('\nVessel website\n\n  cd -- '+"'"+dir.replaceAll("'","'\\''")+"'"+'\n'+
        (values['no-install']?'  npm ci\n':'')+'  npm run dev\n\nEdit app/page.tsx. Run npm run build -- --standalone to package the site.')
    }
  }catch(e){console.error('Vessel · '+e.message);process.exitCode=1}
}
