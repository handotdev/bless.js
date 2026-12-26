import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { setTimeout as wait } from 'node:timers/promises'

export const root = fileURLToPath(new URL('..', import.meta.url))
export const evidence = process.env.BLESS_EVIDENCE_ROOT ?? join(root,'evidence')
export const cli = process.env.BLESS_TEST_CLI ?? join(root, 'packages/blessjs/bin/bless.mjs')
export const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex')
export const text = file => readFileSync(file,'utf8')
export const json = path => JSON.parse(text(path))
export const execute = (cmd, args, cwd, env = process.env) => execFileSync(cmd, args, {
  cwd, env, encoding:'utf8', stdio: ['ignore','pipe','pipe'], timeout: 90000
}).trim()
export const command = (cwd, args, env, bin = cli) => execute(process.execPath, [bin, ...args], cwd, env)
export const build = (cwd, env, bin) => command(cwd, ['build'], env, bin)
export const explain = (cwd, path, env, bin) => JSON.parse(command(cwd, ['explain',path,'--json'],env,bin))
export async function eventually(check, ms = 5000) {
  const deadline = performance.now() + ms
  let error
  while (performance.now() < deadline) {
    try { const value = await check(); if (value) return value } catch (err) { error = err }
    await wait(25)
  }
  throw error ?? new Error('Condition did not become true before timeout')
}

export async function serve(cwd, { engine='blood', mode='start', port=0, host, env=process.env, bin=cli, timeout=15000 }={}) {
  const started = performance.now()
  const binding = host ? ['--host',host] : []
  const child = spawn(process.execPath,[bin, mode,'--engine',engine,'--port',String(port),...binding],{
    cwd, env, stdio:['ignore','pipe','pipe']
  })
  let log = '', stopped = false, readyMs
  const address = /http:\/\/127\.0\.0\.1:\d+/
  const record = part => {
    log = (log + part).slice(-64000)
    if (readyMs===undefined && address.test(log)) readyMs = performance.now()-started
  }
  child.stdout.on('data', record)
  child.stderr.on('data', record)
  const exited = once(child,'exit')
  const stop = async () => {
    if (stopped) return
    stopped = true
    if (child.exitCode == null && child.signalCode == null) child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 5500).unref()
    const [code, signal] = await exited
    clearTimeout(timer)
    assert.equal(signal, null, 'Abnormal stop. ' + log)
    assert.equal(code, 0, 'Server error. ' + log)
  }
  try {
    const url = await Promise.race([
      eventually(() => log.match(address)?.[0], timeout),
      exited.then(() => { throw Error('Server exited during startup. ' + log) })
    ])
    assert.ok(log.includes('· ' + engine))
    return { url, readyMs, pid: child.pid, stop, logs: () => log, get: (path, init={}) => fetch(url + path, {signal:AbortSignal.timeout(12000), ...init}) }
  } catch (err) {
    if (child.exitCode == null) await stop().catch(() => {})
    throw err
  }
}

export function watchErrors(page) {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (['warning','error'].includes(message.type()) && !/Failed to load resource: the server responded with a status of (404|500)/.test(message.text()))
      errors.push(message.text().slice(0,400))
  })
  return errors
}
