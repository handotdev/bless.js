// Run a single isolated production fixture. Stop its process group on every exit path.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { closeSync, openSync } from 'node:fs'
import { createServer } from 'node:net'
import { resolve } from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'
import { request, validate } from '../http.mjs'
import { adapters } from './suite.mjs'

const loopback = '127.0.0.1'
const startupLimit = 30_000
function launchSpec(server, host, port) {
  const args = ['--host', host, '--port', String(port)]
  switch (server) {
    case 'standalone': return ['standalone', './dist/listening-room', ...args]
    case 'default': return ['vessel', process.execPath, 'node_modules/vessel-react/bin/vessel.mjs', 'start', ...args]
    case 'next-app':
    case 'next-pages': return [server === 'next-app' ? 'next' : 'pages', process.execPath,
      'node_modules/next/dist/bin/next', 'start', '--hostname', host, '--port', String(port)]
    case 'router-node': return ['router', process.execPath, 'router-node.mjs']
    case 'start': return ['start', process.execPath, '.output/server/index.mjs']
    default: throw Error('Unknown benchmark server')
  }
}

// Only target the detached group created for this run, including subprocesses
// left behind by an early exit of the framework's entry point.
function groupSignal(pid, signal) {
  try {
    process.kill(-pid, signal)
    return true
  } catch (err) {
    if (err.code === 'ESRCH') return false
    // macOS can report EPERM briefly for an exiting group. Treat a
    // permission error on an existence probe as still present and recheck.
    if (signal === 0 && err.code === 'EPERM') return true
    throw err
  }
}

async function terminate(pid) {
  if (!pid || !groupSignal(pid, 'SIGTERM')) return
  const limit = performance.now() + 4000
  while (true) {
    await pause(25)
    if (!groupSignal(pid, 0)) return
    if (performance.now() >= limit) {
      groupSignal(pid, 'SIGKILL')
      break
    }
  }
}

export async function startServer({ appsRoot, server, host, port, logPath, signal }) {
  if (process.platform === 'win32') throw Error('Use Linux or macOS for process group cleanup')
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid server port')
  if (host !== loopback) throw Error('Only IPv4 loopback is supported')
  const bind = host, probe = host
  const [app, file, ...args] = launchSpec(server, bind, port)
  const cwd = resolve(appsRoot, app)
  signal?.throwIfAborted()

  // Refuse occupied or non-local addresses before sending a readiness probe.
  const test = createServer()
  test.listen({ host: bind, port, exclusive: true })
  await once(test, 'listening')
  await new Promise(done => test.close(done))
  signal?.throwIfAborted()

  const env = server === 'standalone'
    ? { HOME: process.env.HOME, NODE_ENV: 'production', PATH: '' }
    : { ...process.env, NODE_ENV: 'production', HOST: bind, PORT: String(port),
        NITRO_HOST: bind, NITRO_PORT: String(port), NEXT_TELEMETRY_DISABLED: '1' }
  const fd = logPath === '-' ? 2 : openSync(logPath, 'wx', 0o600)
  let child
  const started = performance.now()
  try {
    child = spawn(file, args, { cwd, env, detached: true, stdio: ['ignore', fd, fd] })
  } finally {
    if (logPath !== '-') closeSync(fd)
  }
  await once(child, 'spawn')
  const exited = once(child, 'exit')
  let stopping
  const stop = () => stopping ??= terminate(child.pid)
  function check() {
    if (child.exitCode !== null || child.signalCode !== null) {
      throw Error(server + ' exited unexpectedly (' + (child.signalCode ?? child.exitCode) + ')')
    }
    if (stopping) throw Error(server + ' is stopping')
  }
  const onAbort = () => { stop().catch(() => {}) }
  signal?.addEventListener('abort', onAbort, { once: true })
  try {
    const engine = adapters[server].engine ?? 'next'
    while (true) {
      signal?.throwIfAborted()
      check()
      const left = startupLimit - (performance.now() - started)
      if (left <= 0) throw Error(server + ' timed out during startup')
      const response = await request(port, '/records/blue-hour', false, Math.min(left, 15_000), { host: probe })
      signal?.throwIfAborted()
      check()
      if (response.error === 'connect ECONNREFUSED ' + probe + ':' + port) {
        await pause(20)
        continue
      }
      if (response.error) throw Error(server + ' probe failed: ' + response.error)
      const readyMs = performance.now() - started
      validate(response, { engine, workload: 'ssr', slug: 'blue-hour', seen: new Set() })
      return { pid: child.pid, stop, check, readyMs, exited }
    }
  } catch (err) {
    await stop()
    throw err
  } finally {
    signal?.removeEventListener('abort', onAbort)
  }
}
