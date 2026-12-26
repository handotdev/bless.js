import { once } from 'node:events'
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { startRuntime } from './runtime.mjs'
import { readBuild } from './manifest.mjs'
import { finishProcess } from './shutdown.mjs'

const [build, socket, metadata, listener, owner] = process.argv.slice(2)
const directory = resolve(build)
const runtime = startRuntime({ directory, metadata:resolve(metadata), manifest: readBuild(directory), engine: 'blood' })
let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  await runtime.close()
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
if (owner && !stopping) writeFileSync(join(dirname(directory), 'ready'), String(process.pid), {flag:'wx'})
process.send?.('ready')
