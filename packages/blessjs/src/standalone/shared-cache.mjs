import { pendingFor, privacyReason } from '../cache.mjs'

// Each VM owns its own promises, controllers and resolver functions. The
// native cache sends only a numeric ticket to the worker that registered it.
export class SharedDataCache {
  controllers = new Map()
  listeners = new Map()

  constructor(native) {
    this.native = native
    globalThis.__blessCacheEvent = (ticket, cancel) => {
      if (cancel) {
        // A loader that ignores abort may never settle. Release the cache's
        // last reference here as well as on ordinary promise completion.
        const controller = this.controllers.get(ticket)
        this.controllers.delete(ticket)
        controller?.abort()
      } else for (const ready of this.listeners.get(ticket) || []) ready()
    }
  }

  clear() { this.native.invalidate() }

  async read(key, seconds, request, run) {
    const { signal } = request
    const { native } = this
    const fresh = async () => ({ ...await run(signal, false), decision: seconds ? 'bypass' : 'fresh' })
    if (!seconds || privacyReason(request.headers, request.method)) return fresh()
    signal.throwIfAborted()
    const claim = native.claim(key)
    if (typeof claim === 'string') return { json: claim, decision: 'hit' }
    if (!claim) return fresh()
    const ticket = Math.abs(claim)
    if (claim < 0) {
      let listeners = this.listeners.get(ticket)
      if (!listeners) this.listeners.set(ticket, listeners = new Set())
      let done
      const ready = new Promise(resolve => { listeners.add(done = resolve) })
      await pendingFor(ready, signal, () => {
        listeners.delete(done)
        if (!listeners.size) this.listeners.delete(ticket)
        native.leave(ticket)
      })
      signal.throwIfAborted()
      const json = native.peek(ticket)
      return json === null ? fresh() : { json, decision: 'coalesced' }
    }

    const controller = new AbortController()
    this.controllers.set(ticket, controller)
    const work = Promise.resolve().then(() => run(controller.signal, true)).then(result => {
      const reusable = !controller.signal.aborted && (!result.headers || result.headers.keys().next().done)
      const stored = native.publish(ticket, reusable ? result.json : null, seconds)
      return stored ? { json: result.json, decision: 'miss' } : { ...result, decision: 'bypass' }
    }).catch(error => {
      native.publish(ticket, null, 0)
      throw error
    }).finally(() => this.controllers.delete(ticket))
    return pendingFor(work, signal, () => native.leave(ticket))
  }
}
