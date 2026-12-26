import { once } from 'node:events'
import { startRuntime } from './runtime.mjs'
import { readBuild } from './manifest.mjs'
import { finishProcess } from './shutdown.mjs'

const [directory, socket, metadata, listener] = process.argv.slice(2)
const runtime = startRuntime({ directory, metadata, manifest: readBuild(directory), engine: 'blood' })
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
runtime.server.listen(listener ? { fd:Number(listener) } : socket)
await once(runtime.server, 'listening')
process.send?.('ready')
