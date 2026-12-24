import { copyFileSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import { join, relative } from 'node:path'
import { root } from '../../bench/fixture.mjs'
import { configFrom, help } from './config.mjs'
import { machine, prepare } from './apps.mjs'
import { prepareRelease } from './refresh-input.mjs'
import { buildAll } from './processes.mjs'
import { preflight, traffic } from './trials.mjs'
import { audit } from './audit.mjs'
import { markdown, summary } from './report.mjs'

const args = process.argv.slice(2)
const config = configFrom(args)
if (!config) {
  console.log(help)
  process.exit(0)
}
const parent = join(root,'standalone/evidence/bench')
mkdirSync(parent,{recursive:true})
const output = join(parent,config.label)
mkdirSync(output) // Never overwrite an earlier run.
mkdirSync(join(output,'samples'))
mkdirSync(join(root,'.work'),{recursive:true})
const scratch = mkdtempSync(join(root,'.work/paired-'))
const {work,installed} = prepareRelease(scratch)
const command = ['node','standalone/bench/run.mjs',...args.filter((arg,i)=>
  !arg.startsWith('--label=') && arg!=='--label' && args[i-1]!=='--label')].join(' ')
const data = {
  format:4,status:'started',started:new Date().toISOString(),command,config,installed,workspace:relative(root,work),
  fixtures:{},artifacts:{},builds:[],checks:[],servers:[],browser:[],http:[]
}
function atomic(file,text) {
  const path = join(output,file)
  writeFileSync(path+'.part',text)
  renameSync(path+'.part',path)
}
const json = value=>JSON.stringify(value,null,2)+'\n'
const save = ()=>atomic('run.json',json(data))
console.log('Saving evidence in '+relative(root,output))
save()
try {
  data.host = machine(config)
  for (const target of config.targets) {
    data.fixtures[target] = prepare(join(work,target),target,config)
    save()
  }
  await buildAll(work,data,save)
  if (data.artifacts.standalone && config.only.some(s=>s!=='build')) {
    const archive = join(root,'standalone/artifacts/bench',config.label)
    mkdirSync(join(archive,'..'),{recursive:true})
    mkdirSync(archive)
    const file = join(archive,'listening-room')
    copyFileSync(join(work,'service','listening-room'),file)
    data.savedExecutable = relative(root,file)
    save()
  }
  const seen = new Set()
  await preflight(work,data,seen,save)
  await traffic(work,output,data,seen,save)
  // The independent audit replays persisted samples with its own Set.
  seen.clear()
  data.audit = audit(data,output)
  data.status = data.audit.errors ? 'failed samples' : 'checked'
  if (data.audit.errors) process.exitCode = 1
} catch (error) {
  const clean = s=>s?.replaceAll(root,'.')
  data.status = 'incomplete'
  data.failure = {message:clean(error.message),stack:clean(error.stack),failures:error.failures ?? error.cause?.failures}
  console.error(data.failure.stack)
  process.exitCode = 1
} finally {
  data.finished = new Date().toISOString()
  data.finalLoadAverage = loadavg()
  save()
  if (data.host) {
    const stats = summary(data)
    atomic('summary.json',json(stats))
    atomic('SUMMARY.md',markdown(data,stats))
  }
  if (config.keep) console.log('Kept '+data.workspace)
  else rmSync(scratch,{recursive:true,force:true})
  console.log(relative(root,output))
}
