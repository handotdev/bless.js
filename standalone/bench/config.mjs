import { parseArgs } from 'node:util'
import { workloads } from '../../bench/http.mjs'

const engines = ['node','blood','standalone']
const suites = ['build','check','browser','http']
export const probes = ['pair-file','pair-api','pair-react']
export const target = engine => engine === 'node' || engine === 'blood' ? 'bless' : engine
export const help = `Run from the project root after installing dependencies and building the native hosts.
  node standalone/bench/run.mjs --quick
  node standalone/bench/run.mjs --pages=1000 --only=build --rounds=1
  node standalone/bench/run.mjs --only=http --workloads=ssr,json --probes
  node standalone/bench/run.mjs --engines=node,blood,standalone,next

--engines       node,blood,standalone (add next for the pinned control)
--only          build,check,browser,http (default all)
--pages         base fixture pages, 3–10000 (100)
--rounds        interleaved repetitions (5)
--workers       explicit standalone JS workers, 1–16 (omit for the default)
--concurrency   comma-separated closed-loop client counts (1,32)
--samples       measured requests per HTTP block (10000)
--warmup        discarded requests before each block (192)
--timeout       per-request deadline in milliseconds (10000)
--idle-ms       idle observation per production process tree (1000)
--workloads     ssr,json,static,wave,hit,miss (add delay for an extra page)
--delay-ms      timer in the optional delayed loader (10)
--probes        add three matched tiny-response probes for Bless arms
--label         new directory within standalone/evidence/bench (default timestamp)
--keep          retain the isolated application directories
--quick         5 pages, 1 round, 64 measured and warm-up requests per block
--help          print this text

HTTP measurements always follow a fresh browser and HTTP preflight. Use
--only=check for route validation without Chrome, or --only=build for builds alone.`

export function configFrom(args) {
  const {values:v} = parseArgs({args,options:{
    ...Object.fromEntries(['help','quick','probes','keep'].map(key=>[key,{type:'boolean'}])),
    ...Object.fromEntries(['engines','only','pages','rounds','workers','samples','warmup','timeout','idle-ms','delay-ms','concurrency','workloads','label']
      .map(key=>[key,{type:'string'}]))
  }})
  if (v.help) return
  const integer = (key,number,min,max) => {
    const n = Number(number)
    if (!Number.isSafeInteger(n) || n < min || n > max) throw Error(`--${key} expects ${min}–${max}`)
    return n
  }
  function list(key,defaults,more=[]) {
    const choices = defaults.concat(more)
    const items = v[key]?.split(',') ?? [...defaults]
    if (!items.every(item=>choices.includes(item)) || items.length !== new Set(items).size)
      throw Error(`--${key} expects a subset of ${choices.join(',')}`)
    return items
  }
  const quick = !!v.quick
  const arms = list('engines',engines,['next'])
  const jobs = list('workloads',workloads,['delay',...probes])
  if (v.probes || jobs.some(job=>probes.includes(job)))
    for (const name of probes) if (!jobs.includes(name)) jobs.push(name)
  if (arms.includes('next') && jobs.some(job=>probes.includes(job)))
    throw Error('Run the tiny response probes on the Bless arms. Use the unmodified production fixture for Next.')
  const concurrency = (v.concurrency ?? '1,32').split(',').map(n=>integer('concurrency',n,1,128))
  if (new Set(concurrency).size !== concurrency.length) throw Error('Duplicate concurrency')
  const label = v.label ?? new Date().toISOString().replace(/[:.]/g,'-') + (quick ? '-quick' : '')
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/.test(label)) throw Error('Invalid label')
  const timeout = integer('timeout',v.timeout ?? 10000,50,120000)
  return {
    label, quick, keep:!!v.keep, engines:arms, only:list('only',suites), workloads:jobs, concurrency,
    targets:[...new Set(arms.map(target))], timeout,
    ...(v.workers!==undefined ? {workers:integer('workers',v.workers,1,16)} : {}),
    pages:integer('pages',v.pages ?? (quick ? 5 : 100),3,10000),
    rounds:integer('rounds',v.rounds ?? (quick ? 1 : 5),1,50),
    samples:integer('samples',v.samples ?? (quick ? 64 : 10000),Math.max(...concurrency),100000),
    warmup:integer('warmup',v.warmup ?? (quick ? 64 : 192),Math.max(...concurrency),100000),
    idleMs:integer('idle-ms',v['idle-ms'] ?? (quick ? 150 : 1000),100,120000),
    delayMs:integer('delay-ms',v['delay-ms'] ?? 10,1,timeout-1)
  }
}
