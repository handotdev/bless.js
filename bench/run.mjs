import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"
import { cpus, loadavg } from "node:os"
import { readFileSync, mkdirSync, writeFileSync, renameSync } from "node:fs"
import { join, relative } from "node:path"
import { gzipSync } from "node:zlib"
import { Agent } from "node:http"
import { generate, root, appPath } from "./fixture.mjs"
import { openBrowser, devTrial, browserTrial } from "./browser.mjs"
import { provenance, prepareMeter, build, withServer, snapshot, sha, identifyServer } from "./system.mjs"
import { trial, validate, request, round } from "./http.mjs"
import { markdown, summarize, processCost } from "./report.mjs"
import { configFrom, comparison, help, order } from "./options.mjs"
import { audit } from "./audit.mjs"

const args = process.argv.slice(2)
const config = configFrom(args)
if (!config) {
  console.log(help)
  process.exit(0)
}
const { label, engines, only, trials, pages } = config
const targets = [...new Set(engines.map(e => e === "next" ? e : "bless"))]
const output = join(root, "evidence/bench", label)
const invocation = args.join(" ").replace(/--label[= ]\S+/, "").trim()
const data = {
  format:2, label, config, status: "started", comparison: false, started: new Date().toISOString(),
  command: "npm run bench" + (invocation ? " -- " + invocation : ""),
  host: provenance(engines), fixtures: {}, typeProof: [], checks: [], builds: [], dev: [], browser: [], http: [], servers: []
}
mkdirSync(join(root, "evidence/bench"), { recursive: true })
mkdirSync(output) // never overwrite an earlier run
const samples = join(output, "samples")
const note = text => console.log("  " + text)
const runFile = join(output, "run.json")
const requested = suite => only.includes(suite)
const seen = new Set()
const style = new Map()
const atomic = (path, value) => {
  writeFileSync(path + ".part", value)
  renameSync(path + ".part", path)
}
function save() {
  atomic(runFile, JSON.stringify(data, null, 2) + "\n")
}
function finish() {
  data.finished = new Date().toISOString()
  data.finalLoadAverage = loadavg()
  save()
  const summary = summarize(data)
  atomic(join(output, "summary.json"), JSON.stringify(summary, null, 2) + "\n")
  atomic(join(output, "SUMMARY.md"), markdown(data, summary))
}
function checkText(slug, current) {
  if (style.has(slug)) assert.deepEqual(current, style.get(slug), "Mismatched visible content or CSS")
  else style.set(slug, current)
}
async function usingChrome(run) {
  const browser = await openBrowser()
  try {
    data.chrome = browser.version()
    await run(browser)
  } finally { await browser.close() }
}
function hostTicks() {
  const times = cpus().map(c => c.times)
  return {
    idle: times.reduce((sum, t) => sum + t.idle, 0),
    all: times.reduce((sum, t) => sum + Object.values(t).reduce((a, b) => a + b, 0), 0)
  }
}
async function strictProof(target) {
  const file = join(appPath(target), "app/page.tsx")
  const original = readFileSync(file, "utf8")
  try {
    writeFileSync(file, original + "\nconst expectStrictNullError: string = null\n")
    data.typeProof.push(await build(target, true, true))
  } finally { writeFileSync(file, original) }
}
async function buildAll() {
  const measured = requested("build")
  if (measured) {
    for (const target of targets) {
      note(target + " · require a failed build for an intentional strict-null error")
      await strictProof(target)
      save()
    }
  }
  for (let i = 0; i < (measured ? trials : 1); i++) {
    for (const target of order(targets, i)) {
      for (const cold of measured ? [true, false] : [true]) {
        const result = await build(target, cold)
        note(target + " · " + (cold ? "clean" : "warm") + " build " + (i + 1) + " · " + result.ms.toFixed(0) + " ms")
        data.builds.push({ ...result, index: i, setup: !measured })
        save()
      }
    }
  }
}
async function checkRoutes(server) {
  const { engine, port } = server
  const agent = new Agent({ keepAlive: true, maxSockets: 1 })
  let requests = 0
  const check = async (path, workload, slug, cached) => {
    const response = await request(port, path, agent, config.timeout)
    if (response.error) throw new Error(path + " · " + response.error)
    const serial = validate(response, { engine, workload, slug, seen, cached })
    requests++
    return serial
  }
  try {
    await check("/", "ssr", "index")
    await check("/records/blue-hour", "ssr", "blue-hour")
    await check("/records/blue-hour", "ssr", "blue-hour")
    await check("/api/pulse", "json")
    await check("/api/pulse", "json")
    await check("/poster.svg", "static")
    await check("/wave.svg", "wave")
    const slug = randomUUID().slice(0, 16)
    const first = await check("/archive/" + slug, "miss", slug)
    await check("/archive/" + slug, "hit", slug, first)
    await check("/archive/" + slug + "x", "miss", slug + "x")
    for (let i = 1; i <= pages - 3; i++) {
      const name = "r" + String(i).padStart(4, "0")
      await check("/sets/" + name, "ssr", name)
    }
    return { engine, pages, requests, port, argv: server.argv, verified: true }
  } finally { agent.destroy() }
}
async function checkAll() {
  for (const engine of engines) {
    const result = await withServer(engine, "start", checkRoutes)
    note(engine + " · " + result.pages + " working pages, fresh UUIDs, JSON, two assets and data-cache reuse")
    data.checks.push(result)
    save()
  }
  if (requested("browser") || requested("http")) {
    await usingChrome(async browser => {
      for (let i = 0; i < (requested("browser") ? trials : 1); i++) {
        for (const engine of order(engines, i)) {
          await withServer(engine, "start", async server => {
            const pair = []
            for (const detail of order([false, true], i)) {
              const screenshot = i === 0 && detail ? join(output, engine + ".png") : undefined
              const result = await browserTrial(browser, server, { detail, screenshot })
              checkText(result.slug, result.textAndStyle)
              const row = { ...result, engine, index: i, setup: !requested("browser") }
              data.browser.push(row)
              pair.push(row)
              note(engine + " · " + result.slug + " · " + result.initial.jsGzip + " gzip JS bytes · " + result.navMs + " ms to usable destination")
              save()
            }
            for (const row of pair) {
              const other = pair.find(peer => peer !== row)
              const shared = new Set(other.initial.resources.filter(r => r.script).map(r => r.path))
              row.exclusive = row.initial.resources.filter(r => r.script && !shared.has(r.path))
                .reduce((bytes, r) => bytes + r.gzip, 0)
            }
            save()
          })
        }
      }
    })
  }
}
async function traffic() {
  mkdirSync(samples)
  data.host.meter = prepareMeter()
  const { concurrency, workloads, samples: count, warmup, timeout } = config
  for (let i = 0; i < trials; i++) {
    for (const engine of order(engines, i)) {
      await withServer(engine, "start", async server => {
        data.servers.push({ index: i, engine, pid: server.pid, argv: server.argv, port: server.port, roles:identifyServer(server) })
        for (const c of order(concurrency, i)) {
          for (const workload of order(workloads, i)) {
            const beforeTicks = hostTicks()
            const started = new Date().toISOString()
            const result = await trial({ engine, port: server.port, workload, concurrency: c, count, warmup, seen, timeout,
              snapshot: () => snapshot(server.pid) })
            const afterTicks = hostTicks()
            const busy = 100 * (1 - (afterTicks.idle - beforeTicks.idle) / (afterTicks.all - beforeTicks.all))
            const file = join(samples, [i + 1, engine, workload, c].join("-") + ".json.gz")
            const { samples: rows, ...metrics } = result
            atomic(file, gzipSync(JSON.stringify(rows), { level: 1 }))
            const record = {
              ...metrics, index: i, started, hostBusyPercentIncludingWarmup: round(busy), cost: processCost(result),
              file: relative(output, file), sha256: sha(file)
            }
            data.http.push(record)
            const ms = result.ttfb?.p95.toFixed(3) ?? "n/a"
            note(`${i + 1}/${trials} · ${engine} · ${workload} c${c} · ${ms} ms p95 TTFB · ${result.failed}/${count} failed`)
            save()
          }
        }
      })
    }
  }
}
console.log("Bless benchmark · " + relative(root, output))
try {
  for (const target of targets) data.fixtures[target] = generate(target, pages)
  save()
  if (requested("dev")) {
    await usingChrome(async browser => {
      for (let i = 0; i < trials; i++) {
        for (const engine of order(engines, i)) {
          const result = await devTrial(browser, engine, config.edits)
          checkText("blue-hour", result.textAndStyle)
          note(engine + " · dev " + result.verifiedMs.toFixed(0) + " ms HTML · " +
            result.interactiveMs.toFixed(0) + " ms interactive · " + result.editsMs.length + " preserved edits")
          data.dev.push({ ...result, index: i })
          save()
        }
      }
    })
  }
  if (only.some(suite => suite !== "dev")) {
    await buildAll()
    await checkAll()
  }
  if (requested("http")) await traffic()
  data.audit = audit(data, output)
  data.comparison = comparison(config) && data.audit.errors === 0
  data.status = data.audit.errors ? "invalid samples" : "checked"
  if (data.audit.errors) process.exitCode = 1
} catch (error) {
  data.failure = {
    message: error.message.replaceAll(root, "."),
    failures: error.failures ?? error.cause?.failures,
    stack: error.stack.replaceAll(root, ".")
  }
  data.status = "incomplete"
  process.exitCode = 1
  console.error(data.failure.stack)
} finally {
  finish()
  console.log(relative(root, join(output, "SUMMARY.md")))
}
