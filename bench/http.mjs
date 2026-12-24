import http from "node:http"
import { randomUUID } from "node:crypto"
import { common, wave } from "./fixture.mjs"

// This oracle is intentionally independent of the code under benchmark.
const titles = [
  "Blue Hour", "Silver Line", "Red Planet", "Water Music",
  "Paper Planes", "First Light", "Soft Focus", "Night Drive",
  "Near Field", "Main Street", "Midnight Sun", "After Rain"
]
const poster = common("poster.svg")
const serialPattern = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/
const check = (condition, message) => {
  if (!condition) throw new Error(message)
}
export const workloads = ["ssr", "json", "static", "wave", "hit", "miss"]
export const round = n => Number.isFinite(n) ? Number(n.toFixed(5)) : null

export function validateHTML(body, slug) {
  const serial = /<main data-record="([^"]+)" data-serial="([^"]+)">/.exec(body)
  check(serial?.[1] === slug && serialPattern.test(serial?.[2]), "missing slug or invalid UUID")
  check(body.includes("<header>Frequency FM</header>") &&
    body.includes("<h1>Listening room</h1>") &&
    body.includes("<button>Picks 0</button>") &&
    body.includes('aria-label="Search"') &&
    body.includes("<b>" + slug + "</b>") &&
    body.includes("<footer>" + serial[2] + "</footer></main>") &&
    body.includes(slug === "index" ? 'href="/records/blue-hour"' : 'href="/"') &&
    body.includes("</html>"), "incomplete SSR document")
  let index = 0
  for (let i = 0; i < slug.length; i++) index += slug.charCodeAt(i)
  const list = /<ol>(.+?)<\/ol>/.exec(body)?.[1]
  let expected = ""
  for (let i = 0; i < titles.length; i++) expected += "<li>" + titles[(index + i) % 12] + "</li>"
  check(list === expected, "wrong track order or incomplete list")
  // A regexp capture can retain its entire source document in V8. Keep
  // only the verified ASCII UUID across the millions of freshness checks.
  return Buffer.from(serial[2], "ascii").toString("ascii")
}

export function validate({ status, headers, body }, { engine, workload, slug, seen, cached }) {
  check(status === 200, "HTTP " + status)
  const encoding = headers["content-encoding"] || "identity"
  check(encoding === "identity", "unexpected encoding " + encoding)
  if (engine !== "next") {
    check(headers["x-bless-engine"] === engine, "expected x-bless-engine " + engine)
    if (["hit", "miss", "ssr"].includes(workload)) {
      const expected = workload === "ssr" ? "fresh" : cached ? "hit" : "miss"
      check(headers["x-bless-cache"] === expected, "expected x-bless-cache " + expected)
    }
  }
  const type = headers["content-type"] || ""
  if (workload === "static" || workload === "wave") {
    check(type.startsWith("image/svg+xml") && body === (workload === "wave" ? wave : poster), "incorrect static content")
    return null
  }
  let serial
  if (workload === "json") {
    check(type.startsWith("application/json"), "wrong JSON response type")
    const data = JSON.parse(body)
    check(data.station === "Listening room" && data.tracks === 12 && serialPattern.test(data.serial), "invalid API response")
    serial = data.serial
  } else {
    check(type.startsWith("text/html"), "wrong HTML response type")
    serial = validateHTML(body, slug)
  }
  if (cached) {
    check(serial === cached, "expected data-cache hit")
  } else {
    check(!seen.has(serial), "duplicate UUID in fresh response")
    seen.add(serial)
  }
  return serial
}

export function request(port, path, agent, timeout = 10000, options) {
  const start = performance.now()
  let first, headersAt, status, headers
  let bytes = 0, complete = false
  const chunks = []
  return new Promise(resolve => {
    const req = http.request({
      host: "127.0.0.1", port, path, agent,
      method: options?.method,
      headers: { "accept-encoding": "identity", ...options?.headers }
    })
    const timer = setTimeout(() => {
      req.destroy(new Error("deadline exceeded"))
    }, timeout)
    function onFirst() { first = performance.now() }
    function finish(error) {
      if (complete) return
      complete = true
      const end = performance.now()
      clearTimeout(timer)
      req.socket?.off("data", onFirst)
      resolve({
        start, ttfb: round(first - start), headersAt: round(headersAt - start), total: round(end - start),
        bytes, status, headers, reused: req.reusedSocket, error: error?.message,
        body: error ? "" : Buffer.concat(chunks).toString()
      })
    }
    req.once("socket", socket => socket.prependOnceListener("data", onFirst))
    req.once("error", finish)
    req.on("response", response => {
      headersAt = performance.now()
      status = response.statusCode
      headers = response.headers
      response.on("data", chunk => {
        bytes += chunk.length
        if (bytes > 1_000_000) req.destroy(new Error("response exceeded fixture bound"))
        else chunks.push(chunk)
      })
      response.once("end", finish)
      response.once("error", finish)
    })
    req.end(options?.body)
  })
}

export function stats(numbers) {
  if (!numbers.length) return null
  const sorted = [...numbers].sort((a, b) => a - b)
  // Nearest-rank quantiles; the 99th percentile needs at least 1000 observations
  // for even ten samples in its upper tail.
  const q = rank => sorted[Math.max(0, Math.ceil(sorted.length * rank) - 1)]
  return { n: sorted.length, min: sorted[0], p50: q(.5), p95: q(.95), p99: q(.99),
    max: sorted.at(-1), weakP95: sorted.length < 200, weakP99: sorted.length < 1000 }
}

export function timingStats(samples) {
  const values = new Map()
  for (const sample of samples) {
    if (!sample[10] || sample[9]) continue
    for (const match of sample[10].matchAll(/(?:^|,\s*)(routing|ingress|modules|load|render|handler);dur=([0-9.]+)/g)) {
      const [, key, duration] = match
      if (!values.has(key)) values.set(key, [])
      values.get(key).push(Number(duration))
    }
  }
  return Object.fromEntries([...values].map(([key, durations]) => [key, stats(durations)]))
}

export async function trial({ engine, port, workload, concurrency, count, warmup, seen, snapshot, timeout,
  path: fixedPath, verify = validate }) {
  const agent = new http.Agent({ keepAlive: true, maxSockets: concurrency, maxFreeSockets: concurrency })
  // Fresh prefix also avoids reusing Next's disk cache when rerunning against a warm build.
  const prefix = randomUUID().slice(0, 12)
  let cached, exampleHeaders
  const one = async index => {
    const slug = workload === "miss" ? prefix + "-" + String(index).padStart(6, "0") :
      workload === "hit" ? prefix + "-000000" : "blue-hour"
    const path = workload === "static" ? "/poster.svg" : workload === "wave" ? "/wave.svg" : workload === "json" ? "/api/pulse" :
      (workload === "ssr" ? "/records/" : "/archive/") + slug
    const result = await request(port, fixedPath ?? path, agent, timeout)
    if (index >= warmup && result.headers && !exampleHeaders) {
      const allowed = ["x-bless-engine", "x-powered-by", "cache-control", "x-bless-cache",
        "content-type", "content-encoding", "server-timing", "connection", "transfer-encoding"]
      exampleHeaders = Object.fromEntries(allowed.filter(k => result.headers[k]).map(k => [k, result.headers[k]]))
    }
    let { error } = result
    let serial
    try {
      if (!error) {
        serial = verify(result, { engine, workload, slug, seen, cached })
        if (workload === "hit") cached ||= serial
        check(result.ttfb > 0 && result.ttfb <= result.total, "invalid first-byte timing")
      }
    } catch (err) { error = err.message }
    return [index, result.start, result.ttfb, result.headersAt, result.total,
      result.status, result.bytes, result.reused ? 1 : 0, serial || null, error || null,
      result.headers?.["server-timing"] || null]
  }
  async function batch(offset, size) {
    let cursor = 0
    const samples = new Array(size)
    const origin = performance.now()
    await Promise.all(Array.from({ length: concurrency }, async () => {
      while (cursor < size) {
        const i = cursor++
        const sample = await one(offset + i)
        sample[1] = round(sample[1] - origin)
        samples[i] = sample
      }
    }))
    return { ms: round(performance.now() - origin), samples }
  }
  try {
    if (workload === "hit") {
      const prime = await one(-1)
      if (prime[9]) throw new Error("Cache prime failed: " + prime[9])
    }
    const warmed = await batch(0, warmup)
    const warmErrors = warmed.samples.filter(sample => sample[9])
    if (warmErrors.length) {
      const error = new Error(`${engine} ${workload} warm-up: ${warmErrors.length}/${warmup} failed, first: ${warmErrors[0][9]}`)
      error.failures = warmErrors
      throw error
    }
    const before = snapshot?.()
    const { ms, samples } = await batch(warmup, count)
    const after = snapshot?.()
    const ok = samples.filter(sample => !sample[9])
    const errors = samples.filter(sample => sample[9])
    return {
      engine, workload, concurrency, count, warmup, ms, prefix, cached, exampleHeaders,
      failed: errors.length, errorRate: errors.length / samples.length,
      errors: [...new Set(errors.map(sample => sample[9]))],
      okPerSecond: round(1000 * ok.length / ms), reused: ok.filter(sample => sample[7]).length,
      ttfb: stats(ok.map(sample => sample[2])), headers: stats(ok.map(sample => sample[3])),
      complete: stats(ok.map(sample => sample[4])), bytes: stats(ok.map(sample => sample[6])),
      before, after, phases: timingStats(samples),
      columns: ["index", "startMs", "ttfbMs", "headersMs", "completeMs", "status", "bytes", "reused", "uuid", "error", "serverTiming"],
      samples
    }
  } finally {
    agent.destroy()
  }
}
