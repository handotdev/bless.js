export const defaultBodyBytes = 1024 * 1024
export const uploadBudget = 64 * defaultBodyBytes
const defaultMs = 9000

// The shipped Blood listener buffers a maximum of 1 MiB and allows ten
// seconds between reads. Leave time to return an HTTP error before it closes.
export function serverLimits(engine, env = process.env) {
  function limit(name, fallback, maximum) {
    const raw = env[name]
    if (raw === undefined) return fallback
    const n = Number(raw)
    if (!/^[0-9]+$/.test(raw) || !Number.isSafeInteger(n) || n < 1 || n > maximum)
      throw new Error(`Set ${name} to a whole number from 1 to ${maximum}.`)
    if (engine === 'blood' && n > fallback)
      throw new Error(`${name} exceeds the Blood listener limit of ${fallback}. Use --engine node to raise it.`)
    return n
  }
  return {
    bodyBytes: limit('VESSEL_MAX_BODY_BYTES', defaultBodyBytes, uploadBudget),
    requestMs: limit('VESSEL_REQUEST_TIMEOUT_MS', defaultMs, 3600000),
    streamIdleMs: limit('VESSEL_STREAM_IDLE_TIMEOUT_MS', defaultMs, 3600000)
  }
}

// Keep a first-byte deadline even for a handler returning a pending stream.
// After the first write, only nonempty data can renew the idle allowance.
export function responseDeadline({ requestMs, streamIdleMs }, expire) {
  let timer = setTimeout(expire, requestMs).unref()
  let streaming = false
  return {
    progress() {
      if (!streaming && requestMs !== streamIdleMs) {
        clearTimeout(timer)
        timer = setTimeout(expire, streamIdleMs).unref()
      } else timer.refresh()
      streaming = true
    },
    close() { clearTimeout(timer) }
  }
}
