// Exercise the real CLI, socket handoff and process tree. Only signal a
// PID identified by this test's own API and independently checked parent.
import assert from 'node:assert/strict'
import { spawn, spawnSync, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { Agent, get as httpGet, request as httpRequest } from 'node:http'
import { dirname, join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { build, cli, eventually, root } from './support.mjs'
import { testSDK } from './test-sdk.mjs'

mkdirSync(join(root,'.work'),{recursive:true})
const app = mkdtempSync(join(root,'.work/supervisor-'))
const packed = process.argv.includes('--packed')
const out = join(app, packed ? '.vessel' : '.bless')
const binary = packed ? testSDK(app) : cli
const token = randomUUID()
const runDirs = () => readdirSync(out).filter(s => s.startsWith('run-'))
const ps = (pid, field) => process.platform === 'linux'
  ? (field === 'ppid' ? readFileSync('/proc/'+pid+'/status','utf8').match(/^PPid:\s*(\d+)/m)[1]
    : readFileSync('/proc/'+pid+'/cmdline','utf8').replaceAll('\0',' '))
  : execFileSync('ps',['-p',String(pid),'-o',field+'='],{encoding:'utf8'}).trim()

async function launch({ legacy = false, port = 0 } = {}) {
  let log = ''
  const args = [binary,'start','--port',String(port)]
  if (legacy) args.unshift('--import','data:text/javascript,process.execve=undefined')
  const child = spawn(process.execPath,args,{cwd:app,stdio:['ignore','pipe','pipe'],
    env:{...process.env, SUPERVISION_TEST:token}})
  const closed = once(child,'close')
  for (const stream of [child.stdout,child.stderr]) stream.on('data', part => { log += part })
  const stop = async (signal='SIGTERM') => {
    if (child.exitCode == null && !child.signalCode) child.kill(signal)
    const timer = setTimeout(() => child.kill('SIGKILL'),6500).unref()
    try { return await closed } finally { clearTimeout(timer) }
  }
  try {
    const url = await Promise.race([
      eventually(() => log.match(/http:\/\/127\.0\.0\.1:\d+/)?.[0],15000),
      closed.then(() => { throw Error('Startup failed\n'+log) })
    ])
    const get = (path,init) => fetch(url+path,{signal:AbortSignal.timeout(5000),...init})
    const worker = async () => {
      const response = await get('/identity')
      assert.equal(response.status,200,'Renderer status ' + response.status + '\n' + log)
      const result = await response.json()
      assert.equal(result.token, token)
      assert.equal(result.ppid, child.pid)
      assert.equal(Number(ps(result.pid,'ppid')),child.pid)
      assert.match(ps(result.pid,'command'),/\/renderer\.mjs\s/)
      return result.pid
    }
    return {child,closed,stop,logs:()=>log,get,worker,port:Number(new URL(url).port)}
  } catch (error) {
    await stop()
    throw error
  }
}

// All clients on the first wave need a new public and private connection.
// Keep the same agents for two more waves and verify every uncached reply.
async function firstWave() {
  const server = await launch()
  const clients = Array.from({length:256}, () => new Agent({keepAlive:true,maxSockets:1,maxFreeSockets:1}))
  const seen = new Set(), workers = new Set()
  try {
    for (let wave=0;wave<3;wave++) {
      const attempts = await Promise.allSettled(clients.map(async agent => {
        const req = httpGet({host:'127.0.0.1', port:server.port, path:'/identity', agent, signal:AbortSignal.timeout(15000)})
        const [res] = await once(req,'response')
        let data = ''
        for await (const bytes of res) data += bytes.toString()
        assert.equal(req.reusedSocket,wave>0)
        assert.equal(res.statusCode,200)
        assert.equal(res.headers['x-bless-engine'],'blood')
        const value = JSON.parse(data)
        assert.equal(value.token,token)
        assert.equal(typeof value.serial,'string')
        assert(!seen.has(value.serial))
        seen.add(value.serial)
        workers.add(value.pid)
      }))
      const errors = attempts.filter(result => result.status==='rejected')
      assert.equal(errors.length,0,'Wave '+(wave+1)+' had '+errors.length+' failures. '+errors[0]?.reason+'\n'+server.logs())
    }
    assert.equal(seen.size,768)
    assert.equal(workers.size,1)
    console.log('256 fresh clients and two reuse waves served 768 unique replies')
  } finally {
    for (const agent of clients) agent.destroy()
    assert.deepEqual(await server.stop(),[0,null],server.logs())
  }
}

async function stopped(pid) {
  await eventually(() => {
    try { process.kill(pid,0) } catch (error) { return error.code === 'ESRCH' }
    // An orphan or a worker whose parent is paused can await reaping.
    // Linux may report a zombie leader while another thread still holds
    // the renderer socket. A request sent then is genuinely in flight.
    if (process.platform !== 'linux') return false
    const status = readFileSync('/proc/'+pid+'/status','utf8')
    return /^State:\s*Z/m.test(status) && /^Threads:\s*1$/m.test(status)
  })
}

// Queue a browser write and the previous renderer's hangup in the same
// epoll batch, in that order. A stale hangup must not turn an accepted
// write into a 502. Use the same browser socket across both replacements.
async function reconnect() {
  const server = await launch()
  const agent = new Agent({keepAlive:true,maxSockets:1})
  const address = {host:'127.0.0.1',port:server.port,path:'/identity',agent}
  const {child} = server
  try {
    const [warm] = await once(httpGet({...address, signal:AbortSignal.timeout(5000)}),'response')
    assert.equal(warm.statusCode,200)
    let body = ''
    for await (const part of warm) body += part
    let current = JSON.parse(body).pid
    assert.equal(current,await server.worker())
    for (const value of ['a','b']) {
      assert.equal(Number(ps(current,'ppid')),child.pid)
      assert(child.kill('SIGSTOP'))
      let response
      try {
        await eventually(() => /^State:\s*T/m.test(readFileSync('/proc/'+child.pid+'/status','utf8')))
        const req = httpRequest({...address,method:'POST',signal:AbortSignal.timeout(10000)})
        const finished = once(req,'finish')
        response = once(req,'response')
        req.end(value)
        await finished
        assert(req.reusedSocket)
        process.kill(current,'SIGKILL')
        await stopped(current)
      } finally {
        child.kill('SIGCONT')
      }
      const [reply] = await response
      assert.equal(reply.statusCode,200,'Stale renderer hangup cancelled a new write\n'+server.logs())
      let answer = ''
      for await (const part of reply) answer += part
      assert.equal(answer,'ok')
      const next = await server.worker()
      assert.notEqual(next,current)
      current = next
    }
    assert.equal(readFileSync(join(app,'reconnects'),'utf8'),'ab')
    console.log('Replaced two private sockets on one browser connection, each write acknowledged exactly once')
  } finally {
    agent.destroy()
    assert.deepEqual(await server.stop(),[0,null],server.logs())
  }
}

async function restart() {
  const server = await launch()
  const {child,worker,closed,logs,get} = server
  try {
    assert.match(ps(child.pid,'command'),/\/(?:bless|vessel)-(?:darwin|linux)-(?:arm64|x64) --supervise /)
    assert.equal(runDirs().length,1)
    const conflict = spawnSync(process.execPath,[binary,'start','--port',String(server.port)],
      {cwd:app,encoding:'utf8',timeout:10000})
    assert.equal(conflict.status,1,conflict.stderr)
    assert.ok(conflict.stderr.includes('Port ' + server.port + ' is busy.'),conflict.stderr)
    assert.equal(conflict.stderr.trim().split('\n').at(-1),'npm start -- --port 0')
    assert.equal(runDirs().length,1)
    const socket = join(out,runDirs()[0],'http.sock')
    const first = statSync(socket)
    assert.equal(first.mode & 0o077,0)
    let current = await worker()
    for (let i=0;i<3;i++) {
      // Simulate a write committed just before a crash. A lost reply must
      // not turn into a duplicate submission on a different worker.
      const pending = i === 0 ? get('/identity',{method:'POST',body:'once'}) : null
      if (pending) await eventually(() => readFileSync(join(app,'writes'),'utf8') === 'once')
      assert.equal(Number(ps(current,'ppid')),child.pid)
      process.kill(current,'SIGKILL')
      if (pending) assert.equal((await pending).status,502)
      await stopped(current)
      // The listener must keep serving files and queue a new request on
      // its original socket while the replacement worker comes up.
      assert.equal(await (await get('/native.txt')).text(),token)
      const next = await worker()
      assert.notEqual(next,current)
      if (process.platform === 'darwin') {
        const owner = execFileSync('lsof',['-nP','-tiTCP:'+server.port,'-sTCP:LISTEN'],{encoding:'utf8'})
        assert.equal(owner.trim(),String(child.pid),'Replacement inherited a public socket')
      }
      assert.equal(statSync(socket).ino,first.ino)
      assert.equal(readFileSync(join(app,'writes'),'utf8'),'once')
      current = next
    }
    assert.equal(Number(ps(current,'ppid')),child.pid)
    process.kill(current,'SIGKILL')
    const result = await Promise.race([closed,wait(5500,null,{ref:false})])
    assert.deepEqual(result,[1,null],logs())
    assert.equal(logs().match(/Restarting/g)?.length,3)
    assert.match(logs(),/exited repeatedly/)
    assert.deepEqual(runDirs(),[])
    console.log('Blood owned the CLI PID and socket, restarted three renderers, then stopped a crash loop')
  } finally { await server.stop() }
  const again = await launch({port:server.port})
  let pid
  try {
    pid = await again.worker()
    assert.deepEqual(await again.stop('SIGINT'),[0,null],again.logs())
    await stopped(pid)
    assert.deepEqual(runDirs(),[])
  } finally { await again.stop() }
  const orphan = await launch({port:server.port})
  try {
    pid = await orphan.worker()
    assert.deepEqual(await orphan.stop('SIGKILL'),[null,'SIGKILL'])
    await stopped(pid)
    assert.deepEqual(runDirs(),[])
    console.log('Reused the port, drained on interrupt and exited after abrupt parent loss')
  } finally { await orphan.stop() }
  for (const signal of ['SIGTERM','SIGKILL']) {
    const displaced = await launch()
    try {
      pid = await displaced.worker()
      const run = join(out,runDirs()[0])
      const moved = join(app,'moved-'+signal)
      renameSync(run,moved)
      mkdirSync(run)
      copyFileSync(join(moved,'owner'),join(run,'owner'))
      writeFileSync(join(run,'keep'),token)
      await displaced.stop(signal)
      await stopped(pid)
      assert.equal(readFileSync(join(run,'keep'),'utf8'),token)
      rmSync(run,{recursive:true})
    } finally { await displaced.stop() }
  }
  console.log('Both the listener and the orphaned worker preserved a replacement directory')
}

try {
  if (packed) {
    const listener = join(dirname(binary),'vessel-'+process.platform+'-'+process.arch)
    execFileSync(process.execPath,[join(root,'native/backlog-check.mjs'),listener],{stdio:'inherit',timeout:20000})
  }
  mkdirSync(join(app,'app/identity'),{recursive:true})
  mkdirSync(join(app,'public'))
  copyFileSync(join(root,'tests/fixture/tsconfig.json'),join(app,'tsconfig.json'))
  writeFileSync(join(app,'app/page.tsx'),'export default function Page(){ return <p>ok</p> }')
  writeFileSync(join(app,'app/identity/route.ts'),`
    import { appendFileSync } from 'node:fs'
    export async function POST(request:Request) {
      const value = await request.text()
      appendFileSync(value === 'once' ? 'writes' : 'reconnects',value)
      if (value === 'once') await new Promise(resolve => setTimeout(resolve,3000))
      return new Response('ok')
    }
    export function GET() {
      return Response.json({pid:process.pid,ppid:process.ppid,token:process.env.SUPERVISION_TEST,serial:crypto.randomUUID()})
    }
  `)
  writeFileSync(join(app,'public/native.txt'), token)
  build(app,process.env,binary)
  await firstWave()
  const fallback = await launch({legacy:true})
  try {
    assert.doesNotMatch(ps(fallback.child.pid,'command'),/ --supervise /)
    await fallback.worker()
  } finally { assert.deepEqual(await fallback.stop(),[0,null],fallback.logs()) }
  assert.deepEqual(runDirs(),[])
  console.log('CLI still supports Node runtimes without process.execve')
  if (typeof process.execve === 'function') {
    await restart()
    if (process.platform === 'linux') await reconnect()
  }
} finally {
  rmSync(app,{recursive:true,force:true})
}
