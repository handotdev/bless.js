// Profile the JavaScript compiler host separately from save-to-repaint timing.
// The esbuild service runs in another process. Idle samples can include it.
import { Session } from 'node:inspector/promises'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs'
import { cpus } from 'node:os'
import { join, basename } from 'node:path'
import { execFileSync } from 'node:child_process'
import { compiler } from '../packages/blessjs/src/build.mjs'
import { appPath, generate, root } from './fixture.mjs'
import { sha } from './system.mjs'
import { stats, round } from './http.mjs'
import assert from 'node:assert/strict'

const label = process.argv[2] ?? 'local'
if (!/^[\w-]+$/.test(label)) throw Error('Use an alphanumeric profile label.')
const count = Number(process.argv[3] ?? 100)
const output = join(root,'evidence/profiles',label+'.json')
assert.ok(!existsSync(output),'Choose another label to preserve existing measurements.')
const fixture = generate('bless',count)
const work = mkdtempSync(join(root,'.work/profile-'))
const dir = join(work,'.bless/dev')
for (const f of ['app','lib','tsconfig.json','public','package.json']) {
  const source = join(appPath('bless'),f)
  if (existsSync(source)) cpSync(source,join(work,f),{recursive:true})
}
const file = join(work,'app/view.tsx')
const original = readFileSync(file,'utf8')
const build = compiler(work,dir,true)
const active = new Set(['app/records/[slug]/page.tsx'])
const session = new Session()
const changes = []
async function edit(n) {
  const next = original.replace('Listening room','Listening room ' + n)
  assert.notEqual(next,original)
  writeFileSync(file,next)
  const start = performance.now()
  const manifest = await build.run(active)
  const elapsed = round(performance.now()-start)
  const detail = manifest.routes.find(r=>r.pattern==='/records/[slug]')
  const changed = detail.js.some(path=>{
    const file = join('client',basename(path))
    const body = manifest.memory?.browser.get(file) ?? readFileSync(join(dir,file))
    return Buffer.from(body).toString().includes('Listening room ' + n)
  })
  assert.ok(changed)
  return elapsed
}
try {
  const start = performance.now()
  await build.run(active)
  const firstBuild = round(performance.now()-start)
  for (let i=0;i<3;i++) await edit(i)
  session.connect()
  await session.post('Profiler.enable')
  await session.post('Profiler.setSamplingInterval',{interval:300})
  await session.post('Profiler.start')
  for (let i=0;i<20;i++) changes.push(await edit(i+10))
  const {profile} = await session.post('Profiler.stop')
  const parent = new Map(), nodes = new Map()
  for (const node of profile.nodes) {
    nodes.set(node.id,node)
    for (const child of node.children ?? []) parent.set(child,node.id)
  }
  const categories = {}, functions = {}
  for (let i=0;i<profile.samples.length;i++) {
    let id = profile.samples[i], label
    const us = profile.timeDeltas[i]
    const {url,functionName:name,lineNumber} = nodes.get(id).callFrame
    const key = `${basename(url)}:${lineNumber+1} ${name || '(anonymous)'}`
    functions[key] = (functions[key]??0)+us
    while(id && !label) {
      const frame = nodes.get(id).callFrame
      if (frame.url.includes('/@babel/') || ['splitPage','refreshSource'].includes(frame.functionName)) label = 'parse and split'
      else if (frame.url.startsWith('node:fs') || frame.url.includes('node:internal/fs')) label = 'filesystem'
      else if (frame.url.includes('/esbuild/')) label = 'esbuild JS bridge'
      else if (['assemble','graph','inputs','closure'].includes(frame.functionName)) label = 'manifest and graph'
      else if (frame.functionName==='(idle)') label = 'idle or awaiting native work'
      else if (frame.functionName==='(garbage collector)') label = 'GC'
      id = parent.get(id)
    }
    label ??= 'other'
    categories[label]=(categories[label]??0)+us
  }
  const rates = obj => Object.fromEntries(Object.entries(obj).sort((a,b)=>b[1]-a[1]).slice(0,16).map(
    ([key,us])=>[key,round(100*us/(profile.endTime-profile.startTime))]))
  const files = ['build','compile-plugins','routes','split'].map(name=>'packages/blessjs/src/'+name+'.mjs')
  const result = {
    time:new Date(),node:process.version,cpu:cpus()[0].model,fixture,firstBuild,edits:changes,summary:stats(changes),
    command:`node bench/edit-profile.mjs ${label} ${count}`,active:[...active],
    process:'Compiler host only, esbuild service is external, excludes watcher, browser and app runtime. 3 warm-ups then 20 verified edits.',
    commit:execFileSync('git',['rev-parse','--short','HEAD'],{encoding:'utf8'}).trim(),
    hashes:Object.fromEntries(files.map(file=>[file,sha(join(root,file))])),
    sampledWallSharePercent:rates(categories),hotFunctionsPercent:rates(functions)
  }
  mkdirSync(join(root,'evidence/profiles'),{recursive:true})
  writeFileSync(output,JSON.stringify(result,null,2)+'\n')
  console.log(result.summary,result.sampledWallSharePercent)
} finally {
  session.disconnect()
  await build.dispose()
  rmSync(work,{recursive:true,force:true})
}
