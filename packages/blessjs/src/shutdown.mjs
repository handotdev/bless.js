import { AsyncLocalStorage } from 'node:async_hooks'

// The app and the CLI can resolve different copies of this package. Share the
// context key, while keeping concurrent exports and servers independent.
const current = globalThis[Symbol.for('bless.shutdown')] ??= new AsyncLocalStorage()

export function onShutdown(cleanup) {
  if (typeof cleanup !== 'function') throw new TypeError('onShutdown() requires a function.')
  const hooks = current.getStore()
  if (!hooks || hooks.closed) throw new Error('Call onShutdown() while the regular server or static export is running.')
  hooks.callbacks.add(cleanup)
  return () => { hooks.callbacks.delete(cleanup) }
}

export function shutdownScope(timeout = 2000) {
  const hooks = { callbacks:new Set(), closed:false }
  let closing
  async function drain() {
    hooks.closed = true
    if (!hooks.callbacks.size) return
    const tasks = Array.from(hooks.callbacks, fn => Promise.resolve().then(() => fn()))
    hooks.callbacks.clear()
    let timer
    try {
      const results = await Promise.race([
        Promise.allSettled(tasks),
        new Promise(resolve => { timer = setTimeout(resolve, timeout) })
      ])
      // Cleanup failures can contain connection strings and credentials.
      if (!results) console.error('Bless · Shutdown callbacks exceeded ' + timeout + ' ms.')
      else if (results.some(result => result.status === 'rejected'))
        console.error('Bless · A shutdown callback failed. Check the app’s resource cleanup.')
    } finally { clearTimeout(timer) }
  }
  return {
    run(fn, ...args) { return current.run(hooks, fn, ...args) },
    close() { return closing ??= drain() }
  }
}

// Only the CLI and its renderer own their processes. Let pending writes flush
// naturally, but bound the wait for unregistered intervals or sockets.
export function finishProcess() {
  setTimeout(() => {
    console.error('Bless · The app left handles open after shutdown. Close shared resources with onShutdown().')
    process.exit(process.exitCode ?? 0)
  }, 400).unref()
}
