import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { spawn, fork } from 'node:child_process'
import { outputRoot, pinBuild, readBuild, writeNativeRoutes } from './manifest.mjs'
import { publicOrigin } from './origin.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const binary = join(here, '..', 'bin', `bless-${process.platform}-${process.arch}`)

function waitFor(child, event, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(reject, new Error(`${label} did not become ready in 12 seconds.`)), 12000)
    const failed = code => finish(reject, new Error(`${label} exited before startup (${code}). Check for a busy port or incompatible binary.`))
    const failedSpawn = error => finish(reject, error)
    function finish(fn, payload) {
      clearTimeout(timer)
      child.off('exit', failed)
      child.off('error', failedSpawn)
      fn(payload)
    }
    child.once('error', failedSpawn)
    child.once('exit', failed)
    event.then(result => finish(resolve, result), failedSpawn)
  })
}

async function stopChild(child) {
  if (!child?.pid || child.exitCode != null || child.signalCode != null) return
  const done = once(child, 'exit').catch(() => {})
  const timer = setTimeout(() => child.kill('SIGKILL'), 3200).unref()
  if (child.connected) child.send('close', () => {})
  else child.kill('SIGTERM')
  await done
  clearTimeout(timer)
}

export async function serve({ root, dev, engine, port, host }) {
  if (engine === 'blood' && !existsSync(binary))
    throw new Error(`No bundled Blood listener for ${process.platform}-${process.arch}. Use --engine node explicitly or install a tested native build.`)
  publicOrigin(process.env.BLESS_ORIGIN)
  const mode = dev ? 'dev' : 'build'
  const out = outputRoot(root, mode)
  const metadata = join(out, mode)
  if (dev) mkdirSync(metadata, {recursive:true,mode:0o700})
  else readBuild(metadata)
  let nativeRoutes
  let renderer, native, runtime, dispose, stopping = false, ready = false, cancelled = false
  let restarts = []
  async function stop(code = 0) {
    if (stopping) return
    stopping = true
    process.exitCode = code
    await dispose?.()
    await stopChild(native)
    await Promise.all([stopChild(renderer), runtime?.close()])
    rmSync(run, { recursive: true, force: true })
  }
  const shutdown = () => {
    // Startup owns all resources until it has installed the watcher disposer.
    // Closing early here could leave a later async launch without an owner.
    cancelled = true
    if (ready) void stop()
  }
  // A terminal interrupt can reach the process group directly and then
  // arrive a second time through npm. Keep the handlers through the drain.
  process.on('SIGINT', shutdown)
  process.on('SIGTERM', shutdown)
  // The new directory is immediately visible to other processes. Own both
  // stop signals before creating anything that needs to be cleaned up.
  const run = mkdtempSync(join(out, 'run-'))
  const directory = join(run,mode)
  // Relative socket names also work with deeply nested project paths.
  const socket = relative(root, join(run, 'http.sock'))
  const table = join(run, 'routes.tsv')
  const fail = error => {
    if (stopping) return
    console.error('Bless · ' + error.message)
    void stop(1)
  }
  async function startWorker() {
    if (stopping) return
    if (existsSync(socket)) unlinkSync(socket)
    const proc = renderer = fork(join(here, 'renderer.mjs'), [directory, socket, metadata], {
      cwd: root, stdio: ['ignore','inherit','inherit','ipc'], execArgv: []
    })
    await waitFor(proc, once(proc, 'message'), 'React renderer')
    proc.once('exit', () => {
      if (stopping) return
      const now = Date.now()
      restarts = restarts.filter(t => now - t < 30000)
      if (restarts.length >= 3) return fail(new Error('React renderer exited repeatedly. Inspect the app and run bless start again.'))
      restarts.push(now)
      console.error('Bless · React renderer exited. Restarting on the same private socket.')
      startWorker().catch(fail)
    })
  }
  async function onBuild(manifest, changes, activation) {
    if (cancelled || stopping) return
    if (dev) renameSync(join(directory,'manifest.json'), join(metadata,'manifest.json'))
    if (engine === 'blood') nativeRoutes = writeNativeRoutes(table, directory, manifest, nativeRoutes)
    if (runtime) return runtime.update(manifest,activation)
    if (engine === 'blood' && !dev) {
      await startWorker()
    } else {
      const { startRuntime } = await import('./runtime.mjs')
      if (cancelled) return
      runtime = startRuntime({ directory, metadata, manifest, engine, changes })
      if (engine === 'blood') runtime.server.listen(socket)
      else runtime.server.listen(port, host)
      await once(runtime.server, 'listening')
      if (engine === 'node') port = runtime.server.address().port
    }
    if (engine === 'blood' && !cancelled) {
      native = spawn(binary, [String(port), socket, table, host], {
        cwd: root, stdio: ['ignore', 'pipe', 'inherit'], env: { BLESS_PARENT: String(process.pid) }
      })
      const lines = createInterface({ input: native.stdout })
      const [line] = await waitFor(native, once(lines, 'line'), `Blood listener on ${host}:${port}`)
      if (!/^READY \d+$/.test(line)) throw new Error('Blood did not confirm its listening port.')
      port = Number(line.split(' ')[1])
      native.once('exit', () => { if (ready && !stopping) fail(new Error('Blood listener stopped unexpectedly. The engine has not been changed.')) })
    }
  }
  try {
    if (dev) {
      const { development } = await import('./dev.mjs')
      dispose = await development(root, directory, onBuild)
    } else {
      pinBuild(metadata,directory)
      await onBuild(readBuild(directory))
    }
    // A fast listen can complete in the same turn as a queued interrupt.
    // Let pending signals run before advertising a URL or switching builds.
    await new Promise(resolve => setImmediate(resolve))
    if (cancelled) return stop()
    if (stopping) return
    ready = true
    const marker = join(run, 'active')
    writeFileSync(marker, dev ? 'dev' : 'build')
    renameSync(marker, join(out, 'current'))
    console.log(`✦ Bless · ${dev ? 'dev' : 'production'} · ${engine}\n  http://${host}:${port}`)
  } catch (error) {
    await stop(1)
    if (error.code === 'EADDRINUSE') throw new Error(`Port ${port} is busy. Choose a free port with --port or stop the other server.`)
    throw error
  }
}
