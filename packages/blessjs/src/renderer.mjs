import { once } from 'node:events'
import { lstatSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { startRuntime } from './runtime.mjs'
import { readBuild } from './manifest.mjs'
import { finishProcess } from './shutdown.mjs'

const [build, socket, metadata, listener, owner] = process.argv.slice(2)
const directory = resolve(build)
const run = dirname(directory)
const privateRun = /^\.(?:bless|vessel)\/run-[a-zA-Z0-9_-]{6}$/.test(relative(process.cwd(),run))
const original = owner && lstatSync(run,{bigint:true})
const manifest = readBuild(directory, { renderer:true })
const runtime = startRuntime({ directory, metadata:resolve(metadata), manifest, engine:'blood' })

// If the listener was killed it could not release the pinned hard links.
// Never follow a replaced run folder or touch another server's build.
function releaseOrphan() {
  if (!owner || !privateRun || process.ppid === Number(owner) || !original.isDirectory()) return
  try {
    const current = lstatSync(run,{bigint:true})
    if (original.dev === current.dev && original.ino === current.ino &&
        readFileSync(join(run,'owner'),'utf8') === owner) rmSync(run,{recursive:true,force:true})
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Could not release the stopped server’s private build directory.')
  }
}

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  await runtime.close()
  releaseOrphan()
  if (process.connected) process.disconnect()
  finishProcess()
}
process.on('disconnect', stop)
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
process.on('message', message => { if (message === 'close') stop() })
// A native parent has no Node IPC channel to disconnect on an abrupt exit.
if (owner) setInterval(() => { if (process.ppid !== Number(owner)) void stop() }, 250).unref()
runtime.server.listen(listener ? { fd:Number(listener) } : socket)
await once(runtime.server, 'listening')
if (owner && !stopping) writeFileSync(join(run, 'ready'), String(process.pid), {flag:'wx'})
process.send?.('ready')
