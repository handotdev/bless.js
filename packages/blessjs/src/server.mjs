// The server bundle and runtime may have distinct module graphs. A shared
// process hook ensures every route invalidates the same local data cache.
export function invalidate() {
  const clear = globalThis[Symbol.for('bless.invalidate')]
  if (!clear) throw new Error('Call invalidate() inside a running Bless API route.')
  clear()
}
