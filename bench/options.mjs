import { parseArgs } from "node:util"
import { workloads } from "./http.mjs"

const engineNames = ["blood", "node", "next"]
const suites = ["dev", "build", "browser", "http"]
export const help = `Run from the project root after installing both lockfiles.
npm run bench
npm run bench -- --quick
npm run bench -- --only=http --engines=blood,node --workloads=ssr,static,wave
npm run bench -- --only=build --pages=1000 --trials=3

--only           dev,build,browser,http (default all)
--engines        blood,node,next (default all)
--pages          number of interactive pages, plus one API route (100)
--trials         interleaved repetitions (5)
--edits          state-preserving saves per development launch (5)
--samples        measured requests per workload, engine, concurrency and trial (1000)
--warmup         discarded requests before each measured HTTP block (192)
--concurrency    comma-separated closed-loop clients (1,32)
--workloads      ssr,json,static,wave,hit,miss
--timeout        per-request deadline in milliseconds (10000)
--label          new directory name within evidence/bench (default timestamp)
--quick          exploratory defaults: 5 pages, 1 trial, 2 edits, 64 samples, 64 warmups
--help           print this page`

export function configFrom(args) {
  const { values } = parseArgs({
    args,
    options: {
      help: { type: "boolean" }, quick: { type: "boolean" },
      ...Object.fromEntries(["only", "engines", "pages", "trials", "edits", "samples", "warmup",
        "concurrency", "workloads", "timeout", "label"].map(k => [k, { type: "string" }]))
    }
  })
  if (values.help) return null
  const quick = values.quick || false
  function list(flag, choices) {
    const names = values[flag]?.split(",") ?? choices
    if (names.some(v => !choices.includes(v)) || names.length !== new Set(names).size) {
      throw new Error("--" + flag + " expects a subset of " + choices.join(","))
    }
    return names
  }
  function integer(key, value, min, max) {
    const number = Number(value)
    if (!Number.isInteger(number) || number < min || number > max) throw new Error(`--${key} expects ${min}–${max}`)
    return number
  }
  const concurrency = (values.concurrency || "1,32").split(",").map(n => integer("concurrency", n, 1, 128))
  if (concurrency.length !== new Set(concurrency).size) throw new Error("Duplicate concurrency")
  const label = values.label || new Date().toISOString().replace(/[:.]/g, "-") + (quick ? "-quick" : "")
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(label)) throw new Error("Invalid label")
  return {
    label, quick, only: list("only", suites), engines: list("engines", engineNames),
    pages: integer("pages", values.pages ?? (quick ? 5 : 100), 3, 10000),
    trials: integer("trials", values.trials ?? (quick ? 1 : 5), 1, 50),
    edits: integer("edits", values.edits ?? (quick ? 2 : 5), 1, 100),
    samples: integer("samples", values.samples ?? (quick ? 64 : 1000), Math.max(...concurrency), 100000),
    warmup: integer("warmup", values.warmup ?? (quick ? 64 : 192), Math.max(...concurrency), 100000),
    timeout: integer("timeout", values.timeout ?? 10000, 50, 120000),
    concurrency, workloads: list("workloads", workloads)
  }
}

export function comparison(config) {
  return !config.quick && config.engines.length === engineNames.length && config.only.length === suites.length &&
    config.trials >= 5 && config.pages === 100 && config.samples >= 1000 &&
    config.workloads.length === workloads.length && [1, 32].every(n => config.concurrency.includes(n))
}

// Every engine leads one rotation in three. Reverse the order in alternating
// three-round blocks so the same pair needn't always follow one another.
export function order(items, index) {
  const n = items.length
  const base = Math.floor(index / n) % 2 ? [...items].reverse() : items
  return [...base.slice(index % n), ...base.slice(0, index % n)]
}
