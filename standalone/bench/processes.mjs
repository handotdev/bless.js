import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, relative } from 'node:path'
import { root } from '../../bench/fixture.mjs'
import { round } from '../../bench/http.mjs'
import { order } from '../../bench/options.mjs'
import { sha } from '../../bench/system.mjs'
import { target } from './config.mjs'
import { artifact } from './apps.mjs'
import { installedCli } from './refresh-input.mjs'

const active = new Set()
const nodePath = [dirname(process.execPath),'/usr/bin','/bin','/usr/sbin','/sbin'].join(':')
const next = join('node_modules/next/dist/bin/next')
const alive = child => child.exitCode == null && child.signalCode == null
function group(child,signal) {
  if (child.pid) try { process.kill(-child.pid,signal) }
  catch (error) { if (error.code !== 'ESRCH') throw error }
}
for (const signal of ['SIGINT','SIGTERM']) process.once(signal,()=>{
  for (const child of active) group(child,'SIGTERM')
  setTimeout(()=>{for (const child of active) group(child,'SIGKILL')},2000).unref()
})

export function readyPort(engine,text) {
  const match = engine === 'standalone' ? /(?:^|\n)READY (\d+)\r?\n/.exec(text)
    : /http:\/\/127\.0\.0\.1:(\d+)(?=\s)/.exec(text)
  if (engine === 'next' && !text.includes('Ready in ')) return
  if (match && Number(match[1]) > 0 && Number(match[1]) < 65536) return Number(match[1])
}

function launch(work, cwd, argv, engine, database) {
  const native = argv[0] !== process.execPath
  const named = argv.map((arg,i)=>i===0 && !native ? 'node' : arg.startsWith(root+'/') ? relative(root,arg) : arg)
  const env = {HOME:join(work,'home'),PATH:native ? '' : nodePath,LANG:'en_US.UTF-8',NODE_ENV:'production',
    NO_COLOR:'1',NEXT_TELEMETRY_DISABLED:'1'}
  if (database) env.BLESS_SHOP_DB = database
  const start = performance.now()
  const child = spawn(argv[0],argv.slice(1),{cwd,env,detached:true,stdio:['ignore','pipe','pipe']})
  active.add(child)
  let log = '', ready
  const started = new Promise(resolve=>{ready=resolve})
  function output(value) {
    log = (log+value).slice(-24000)
    if (!engine || !ready) return
    const port = readyPort(engine,log.replace(/\u001b\[[0-9;]*m/g,''))
    if (port) {
      ready({port,readyMs:round(performance.now()-start)})
      ready = undefined
    }
  }
  child.stdout.on('data',output)
  child.stderr.on('data',output)
  child.once('error',error=>output(error.message))
  const closed = new Promise(resolve=>child.once('close',(code,signal)=>{
    active.delete(child)
    ready?.(null)
    resolve({code,signal,ms:round(performance.now()-start)})
  }))
  return {child,start,closed,started,argv:named,cwd:relative(root,cwd),log:()=>log.replaceAll(root,'.')}
}

async function build(work,engine,index,phase) {
  const dir = join(work,engine)
  const argv = [process.execPath,engine === 'next' ? next : installedCli(work),'build']
  if (engine === 'standalone') argv.push('--standalone')
  if (phase === 'clean') for (const item of ['.bless','.next','dist','tsconfig.tsbuildinfo'])
    rmSync(join(dir,item),{recursive:true,force:true})
  const file = join(dir,'app/view.tsx')
  const original = readFileSync(file,'utf8')
  const changed = original.replace('<h1>Listening room</h1>',`<h1>Listening room ${index+1}</h1>`)
  if (changed === original) throw Error('The fixture heading changed. Review the edit probe.')
  const before = performance.now()
  if (phase === 'edit') writeFileSync(file,changed)
  try {
    const task = launch(work,dir,argv)
    const timer = setTimeout(()=>group(task.child,'SIGKILL'),600000)
    const result = await task.closed
    clearTimeout(timer)
    if (result.code !== 0) throw Error(`${engine} ${phase} build failed\n${task.log()}`)
    const output = {}
    if (engine === 'standalone') {
      const report = JSON.parse(readFileSync(join(dir,'.bless/build/standalone.json'),'utf8'))
      const executable = join(dir,report.output)
      output.sha256 = sha(executable)
      output.bytes = report.bytes
      if (output.sha256!==report.sha256) throw Error('Packaged bytes differ from the build report.')
      if (phase==='edit' && !readFileSync(executable).includes('Listening room '+(index+1)))
        throw Error('The new heading was missing from the changed executable.')
    }
    return {engine,phase,index,argv:task.argv,cwd:task.cwd,code:result.code,log:task.log(),
      viewSha256:sha(file),...output,ms:round(result.ms+(phase==='edit' ? task.start-before : 0))}
  } finally {
    if (phase === 'edit') writeFileSync(file,original)
  }
}

export async function buildAll(work, data, save) {
  const {config} = data
  const measured = config.only.includes('build')
  const serve = config.only.some(s=>s!=='build')
  const rounds = measured ? config.rounds : 1
  for (let index=0;index<rounds;index++) for (const engine of order(config.targets,index)) {
    const phases = measured ? ['clean','repeat','edit'] : ['clean']
    for (const phase of phases) {
      const row = await build(work,engine,index,phase)
      data.builds.push(row)
      console.log(`${index+1}/${rounds} ${engine} ${phase} · ${row.ms} ms`)
      if (phase === 'clean' && index === rounds-1) data.artifacts[engine] = artifact(join(work,engine),engine)
      save()
    }
    if (measured && serve && index === rounds-1) {
      // Restore the pristine source program before measuring any server.
      data.builds.push(await build(work,engine,index,'restore'))
      data.artifacts[engine] = artifact(join(work,engine),engine)
      save()
    }
  }
  if (serve && data.artifacts.standalone) {
    const {output,sha256} = data.artifacts.standalone.executable
    const service = join(work,'service')
    mkdirSync(service)
    const deployed = join(service,'listening-room')
    copyFileSync(join(work,'standalone',output),deployed)
    if (sha(deployed)!==sha256) throw Error('Relocation changed the standalone executable')
  }
}

// The legacy listener's process-role check verifies the numeric port in
// its argv against the TCP owner. Allocate before the timed process spawn.
async function freePort() {
  const socket = createServer()
  socket.listen(0,'127.0.0.1')
  await once(socket,'listening')
  const {port} = socket.address()
  await new Promise(resolve=>socket.close(resolve))
  return String(port)
}

export async function withServer(work, engine, config, run) {
  const native = engine === 'standalone'
  const cwd = join(work,native ? 'service' : target(engine))
  const argv = native ? [join(cwd,config.executable??'listening-room'),'--host','127.0.0.1']
    : engine === 'next' ? [process.execPath,next,'start','--hostname','127.0.0.1']
    : [process.execPath,config.cli??installedCli(work),'start','--engine',engine,'--host','127.0.0.1']
  const port = engine === 'blood' ? await freePort() : '0'
  if (native && config.workers) argv.push('--workers',String(config.workers))
  const task = launch(work,cwd,[...argv,'--port',port],engine,config.database)
  const timer = setTimeout(()=>group(task.child,'SIGKILL'),45000)
  let failure
  try {
    const ready = await task.started
    clearTimeout(timer)
    if (!ready) throw Error('The process exited or failed to report a listening port within 45 seconds.')
    return await run({...ready, engine, start:task.start, pid:task.child.pid, argv:task.argv, cwd:task.cwd,
      url:'http://127.0.0.1:'+ready.port})
  } catch (error) {
    failure = error
    throw Error(`${engine} · ${error.message}\n${task.log().slice(-3000)}`,{cause:error})
  } finally {
    clearTimeout(timer)
    const running = alive(task.child)
    if (running) task.child.kill('SIGTERM')
    const forced = setTimeout(()=>group(task.child,'SIGKILL'),5000)
    const end = await task.closed
    clearTimeout(forced)
    group(task.child,'SIGKILL')
    if (!failure && (!running || end.signal === 'SIGKILL' || (end.code && end.code !== 143)))
      throw Error(`${engine} failed to stop cleanly. ${task.log()}`)
  }
}
