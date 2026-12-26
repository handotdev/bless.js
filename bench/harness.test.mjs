import test from "node:test"
import assert from "node:assert/strict"
import { wave, common } from "./fixture.mjs"
import { validate, stats, timingStats } from "./http.mjs"
import { configFrom, order, comparison } from "./options.mjs"
import { processCost, spread } from "./report.mjs"
import { compatible, delta } from "./compare.mjs"
import { bloodProcesses } from "./audit.mjs"

test("the native listener may own the renderer while the renderer stays distinct", () => {
  assert.equal(bloodProcesses({supervisor:10, listener:10, renderer:11}),2)
  assert.equal(bloodProcesses({supervisor:10, listener:12, renderer:11}),3)
  assert.throws(() => bloodProcesses({supervisor:10, listener:10, renderer:10}))
  assert.throws(() => bloodProcesses({supervisor:10, listener:12, renderer:12}))
  assert.throws(() => bloodProcesses({supervisor:10, listener:12}))
})

const id = "ddaeabfd-ef79-42c2-89a2-aa37012910b4"
const other = "a5216d12-6984-4a02-baf2-5625d397d016"
const tracks = ["Water Music", "Paper Planes", "First Light", "Soft Focus", "Night Drive",
  "Near Field", "Main Street", "Midnight Sun", "After Rain", "Blue Hour", "Silver Line", "Red Planet"]
function html(serial = id) {
  return `<!doctype html><html><body><header>Frequency FM</header><main data-record="blue-hour" data-serial="${serial}"><h1>Listening room</h1><b>blue-hour</b><input aria-label="Search"><button>Picks 0</button><ol>${tracks.map(t => "<li>" + t + "</li>").join("")}</ol><a href="/">Browse all</a><footer>${serial}</footer></main></body></html>`
}
const response = (decision, serial) => ({
  status: 200, body: html(serial),
  headers: { "x-bless-engine": "node", "content-type": "text/html", "x-bless-cache": decision }
})
const expected = () => ({ engine: "node", workload: "ssr", slug: "blue-hour", seen: new Set() })

test("forbid stale renders even when route + complete HTML are correct", () => {
  const contract = expected()
  assert.equal(validate(response("fresh"), contract), id)
  assert.throws(() => validate(response("fresh"), contract), /duplicate UUID/)
  assert.equal(validate(response("fresh", other), contract), other)
})

test("forbid shell, missing item, wrong order, wrong slug, compression and adapter drift", () => {
  for (const body of [html().slice(0, 120), html().replace("<li>After Rain</li>", ""),
    html().replace("Paper Planes", "Blue Hour"), html().replace("blue-hour", "red-planet")]) {
    assert.throws(() => validate({ ...response("fresh"), body }, expected()))
  }
  const wrongEngine = response("fresh")
  wrongEngine.headers["x-bless-engine"] = "blood"
  assert.throws(() => validate(wrongEngine, expected()), /x-bless-engine/)
  const compressed = response("fresh")
  compressed.headers["content-encoding"] = "gzip"
  assert.throws(() => validate(compressed, expected()), /encoding/)
  assert.throws(() => validate({ ...response("fresh"), status: 503 }, expected()), /503/)
})

test("distinguish cache hit, miss, fresh and false hits", () => {
  const contract = { ...expected(), workload: "hit" }
  assert.equal(validate(response("miss"), contract), id)
  contract.cached = id
  assert.equal(validate(response("hit"), contract), id)
  assert.throws(() => validate(response("hit", other), contract), /expected data-cache hit/)
  assert.throws(() => validate(response("fresh"), contract), /x-bless-cache/)
  assert.throws(() => validate(response("hit"), { ...expected(), workload: "miss" }), /x-bless-cache/)
  const next = { ...contract, engine: "next" }
  assert.throws(() => validate(response("hit", other), next), /expected data-cache hit/)
})

test("both exact static files and API shape are checked", () => {
  const headers = { "content-type": "image/svg+xml", "x-bless-engine": "node" }
  for (const [workload, body] of [["static", common("poster.svg")], ["wave", wave]]) {
    const contract = { ...expected(), workload }
    assert.equal(validate({ status: 200, headers, body }, contract), null)
    assert.throws(() => validate({ status: 200, headers, body: body + " " }, contract), /static content/)
  }
  headers["content-type"] = "application/json"
  const json = { status: 200, headers, body: JSON.stringify({ station: "Listening room", tracks: 12, serial: id }) }
  const contract = { ...expected(), workload: "json" }
  assert.equal(validate(json, contract), id)
  assert.throws(() => validate(json, contract), /duplicate UUID/)
  assert.throws(() => validate({ ...json, body: "{}" }, contract), /invalid API/)
})

test("nearest-rank tails flag weak sample sizes, independent of interleaving", () => {
  assert.equal(stats([]), null)
  for (const n of [1, 5, 24, 64, 199, 200, 201, 999, 1000, 1024, 10000]) {
    const result = stats(Array.from({ length: n }, (_, i) => n - i))
    assert.equal(result.p50, Math.ceil(n / 2))
    assert.equal(result.p95, Math.ceil(n * 95 / 100))
    assert.equal(result.p99, Math.ceil(n * 99 / 100))
    assert.equal(result.weakP95, n < 200)
    assert.equal(result.weakP99, n < 1000)
  }
  assert.deepEqual(spread([4, undefined, 2, 1, null, 3]), { n: 4, min: 1, median: 2.5, max: 4 })
  assert.equal(spread([null, undefined]), null)
})

test("summed process tree CPU, RSS snapshots and overlapping phase measurements", () => {
  const before = { processes: [[12], [13]], cpuMs: 400, rssMiB: 64 }
  const after = { processes: [[13], [12]], cpuMs: 700, rssMiB: 120 }
  assert.deepEqual(processCost({ before, after, ms: 200 }),
    { stable: true, processes: 2, cpuMs: 300, cpuPercent: 150, rssMiB: 120 })
  assert.equal(processCost({ before, after: { ...after, processes: [[13]] }, ms: 200 }).cpuPercent, null)
  const row = (error, text) => [...Array(9), error, text]
  const details = timingStats([row(null, "routing;dur=0.012, handler;dur=1.1, render;dur=0.05"),
    row("failed", "handler;dur=100"), row(null, "handler;dur=0.3")])
  assert.equal(details.handler.n, 2)
  assert.equal(details.handler.p50, .3)
  assert.equal(details.routing.p95, .012)
  assert.equal(details.render.p50, .05)
  assert.equal(details.ingress, undefined)
})

test("quick, partial and under-sampled runs cannot be presented as the full comparison", () => {
  assert.ok(comparison(configFrom([])))
  for (const arg of ["--trials=4", "--engines=node", "--concurrency=1", "--pages=1000", "--only=dev",
    "--quick", "--samples=999", "--workloads=ssr"]) assert.equal(comparison(configFrom([arg])), false)
  for (const arg of ["--trials=0", "--label=../x", "--engines=other", "--concurrency=1,1",
    "--samples=4", "--pages=2", "--only=browser,browser", "--engines=next,node,node"]) {
    assert.throws(() => configFrom([arg]))
  }
  const names = ["blood", "node", "next"]
  for (let i = 0; i < 12; ++i) assert.deepEqual([...order(names, i)].sort(), names.toSorted())
  assert.deepEqual([0, 1, 2].map(i => order(names, i)[0]), names)
})

test("optimization reports flag altered fixtures, harness code and sampling", () => {
  const first = { host: { cpu: "fixture", versions: { react: "19" }, hashes: { "bench/http.mjs": "v1" } },
    config: configFrom([]), fixtures: { bless: { sha256: "original" } } }
  const changed = structuredClone(first)
  changed.host.hashes["packages/blessjs/src/runtime.mjs"] = "v2"
  assert.deepEqual(compatible(first, changed), ["packages/blessjs/src/runtime.mjs"])
  changed.host.hashes["bench/http.mjs"] = "v2"
  assert.throws(() => compatible(first, changed), /Measurement code/)
  changed.config.samples = 10000
  assert.throws(() => compatible(first, changed), /Collection settings/)
  assert.throws(() => compatible(first, { ...first, fixtures: {} }), /Fixture changed/)
  assert.equal(delta(10, 8), "-20.00%")
  assert.equal(delta(20, 21), "+5.00%")
  assert.equal(delta(0, 10), "—")
})
