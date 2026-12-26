import { accessSync, constants, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, renameSync, unlinkSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { once } from 'node:events'
import { createInterface } from 'node:readline'
import { spawn, fork } from 'node:child_process'
import { buildManifestPath, outputRoot, pinBuild, readBuild, writeNativeRoutes } from './manifest.mjs'
import { publicOrigin } from './origin.mjs'
import { serverLimits } from './server-limits.mjs'
import { accessLogEnabled } from './trace.mjs'
import { finishProcess } from './shutdown.mjs'

const here = dirname(fileURLToPath(import.meta.url))
const binary = join(here, '..', 'bin', `bless-${process.platform}-${process.arch}`)

function waitFor(child, event, label) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => finish(reject, new Error(`${label} did not become ready in 12 seconds.`)), 12000)
    const failed = code => finish(reject, new Error(`${label} exited before startup (${code}). Check for a busy port or incompatible binary.`))
    const failedSpawn = error => finish(reject, error)
    function finish(fn, payload) {
      clearTimeout(timer)
      child.off('close', failed)
      child.off('error', failedSpawn)
      fn(payload)
    }
    child.once('error', failedSpawn)
    // Wait for the native listener's startup diagnostic to drain before rejecting.
    child.once('close', failed)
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

export async function serve({ root, dev, engine, port: requestedPort, host, debug = false, noOpen = false, nativeReady }) {
  let port = Number(requestedPort ?? 3000)
  if (requestedPort !== undefined && (!/^\d+$/.test(requestedPort) || port > 65535))
    throw new Error('Use a port from 0 to 65535.')
  if (engine === 'blood' && !existsSync(binary))
    throw new Error(`No bundled Blood listener for ${process.platform}-${process.arch}. Use --engine node explicitly or install a tested native build.`)
  publicOrigin(process.env.BLESS_ORIGIN)
  // Report configuration errors here, before forking a renderer or watching.
  serverLimits(engine)
  accessLogEnabled()
  const mode = dev ? 'dev' : 'build'
  const out = outputRoot(root, mode)
  const metadata = join(out, mode)
  if (dev) mkdirSync(metadata, {recursive:true,mode:0o700})
  else buildManifestPath(metadata) // Validate and index once, from the pinned copy below.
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
    if (runtime) finishProcess()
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
      cwd: root, stdio: ['ignore','inherit','inherit','ipc'], execArgv: [],
      ...(process.platform === 'darwin' && { execPath:binary, execArgv:['--renderer', process.execPath] })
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
  async function listen(port) {
    if (engine === 'node') {
      runtime.server.listen(port, host)
      await once(runtime.server, 'listening')
      return runtime.server.address().port
    }
    native = spawn(binary, [String(port), socket, table, host], {
      cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { BLESS_PARENT: String(process.pid) }
    })
    // Blood exits with status 1 for all I/O failures. Only a bind conflict
    // should trigger another attempt. Forward all other diagnostics.
    let busy = false
    const errors = createInterface({ input: native.stderr })
    errors.on('line', line => {
      if (line.startsWith(`Blood could not serve ${host}:${port} (Address already in use)`)) busy = true
      else console.error(line)
    })
    const lines = createInterface({ input: native.stdout })
    const [line] = await waitFor(native, once(lines, 'line'), `Blood listener on ${host}:${port}`).catch(error => {
      if (busy && native.exitCode === 1) error.code = 'EADDRINUSE'
      throw error
    })
    if (!/^READY \d+$/.test(line)) throw new Error('Blood did not confirm its listening port.')
    native.once('exit', () => { if (ready && !stopping) fail(new Error('Blood listener stopped unexpectedly. The engine has not been changed.')) })
    return Number(line.split(' ')[1])
  }
  async function onBuild(manifest, changes, activation) {
    if (cancelled || stopping) return
    if (dev) renameSync(join(directory,'manifest.json'), join(metadata,'manifest.json'))
    if (engine === 'blood') nativeRoutes = writeNativeRoutes(table, directory, manifest, nativeRoutes)
    if (runtime) return runtime.update(manifest,activation)
    if (engine === 'blood' && !dev) {
      // Only the dedicated CLI may hand its PID to Blood. Keep the JS
      // supervisor for embedded callers and older Node releases.
      if (nativeReady && typeof process.execve === 'function' && !process.connected) {
        accessSync(binary, constants.X_OK)
        writeFileSync(join(run,'active'), 'build')
        writeFileSync(join(run,'owner'), String(process.pid))
        // Flush the CLI header and deliver any interrupt queued during pinning.
        await new Promise(resolve => process.stdout.write('', resolve))
        await new Promise(resolve => setTimeout(resolve, 5))
        if (cancelled) return
        process.execve(binary, [binary, '--supervise', requestedPort === undefined ? 'auto' : String(port),
          host, relative(root, run), process.execPath, join(here,'renderer.mjs'), nativeReady], process.env)
        throw new Error('Could not transfer control to the Blood listener.')
      }
      await startWorker()
    } else {
      const { startRuntime } = await import('./runtime.mjs')
      if (cancelled) return
      runtime = startRuntime({ directory, metadata, manifest, engine, changes, debug })
      if (engine === 'blood') {
        runtime.server.listen(socket)
        await once(runtime.server, 'listening')
      }
    }
    while (!cancelled && !stopping) {
      try {
        port = await listen(port)
        return
      } catch (error) {
        if (error.code !== 'EADDRINUSE') throw error
        if (requestedPort !== undefined) {
          const command = dev ? 'npm run dev' : 'npm start'
          const adapter = engine === 'node' ? ' --engine node' : ''
          const binding = host === '0.0.0.0' ? ' --host 0.0.0.0' : ''
          const flags = (noOpen ? ' --no-open' : '') + (debug ? ' --debug' : '')
          throw new Error(`Port ${port} is busy. Stop the other server or retry on a free port.\n${command} -- --port 0${adapter}${binding}${flags}`)
        }
        if (port === 65535) throw new Error('No free port from 3000 to 65535. Choose a different port with --port.')
        port++
      }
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
    throw error
  }
}
