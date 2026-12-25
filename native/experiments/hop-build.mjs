// Test-only clocks. Build in a disposable directory. The distributed listener,
// request parser, renderer module and HTTP client on disk remain untouched.
import { macCompiler } from '../toolchain.mjs'
import { cpSync,readFileSync,writeFileSync,mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { root } from '../../bench/fixture.mjs'

function change(file,before,after) {
  const text=readFileSync(file,'utf8')
  assert.equal(text.split(before).length,2,'Expected one instrumentation site · '+before)
  writeFileSync(file,text.replace(before,()=>after))
}

export function buildProbe(work) {
  const source=join(work,'native')
  mkdirSync(source)
  for(const item of ['package.blood','src']) cpSync(join(root,'native',item),join(source,item),{recursive:true})
  const transport=join(source,'src/transport.blood')
  const server=join(source,'src/server.blood')
  change(transport,'    route_ns: u64 = 0,',`    route_ns: u64 = 0,
    hop_dispatch: u64 = 0,
    hop_read: u64 = 0,`)
  change(transport,'pub struct Runtime {',`pub struct Hop {
    route: u64,
    dispatch: u64,
    received: u64,
    started: u64,
    finished: u64,
}

pub struct Runtime {
    probes: Vec<Hop>,`)
  // Carry three extra digits on the private channel. The probe renderer
  // restores the exact microsecond value before the application sees it.
  change(transport,'c.to_node.push_u64(node_clock_ns() / 1000)',`c.hop_dispatch = node_clock_ns()
    c.hop_read = 0
    c.to_node.push_u64(c.hop_dispatch)`)
  change(transport,`-> bool needs { std.sys.Net, std.sys.Poll } {
    if c.upstream < 0`,`-> bool needs { std.sys.Net, std.sys.Poll, DarwinClock } {
    if c.upstream < 0`)
  change(transport,'    let n = receive(c.upstream, mut c.to_client, SLAB)',`    let n = receive(c.upstream, mut c.to_client, SLAB)
    if n > 0 && c.hop_read == 0 { c.hop_read = node_clock_ns() }`)
  change(transport,'            if !send(c.browser, mut c.to_client, mut c.sent) { return false }',`            let wire = node_clock_ns()
            if !send(c.browser, mut c.to_client, mut c.sent) { return false }
            if c.hop_dispatch != 0 && c.hop_read != 0 {
                let done = node_clock_ns()
                runtime.probes.push(Hop { route: c.route_ns, dispatch: c.hop_dispatch,
                    received: c.hop_read, started: wire, finished: done })
                c.hop_dispatch = 0
            }`)
  change(server,'    let runtime = Runtime {',`    let runtime = Runtime {
        probes: Vec.with_capacity(100000),`)
  change(server,'    run(mut runtime, listener, owner, mut p, signals)?',`    run(mut runtime, listener, owner, mut p, signals)?
    for hop in runtime.probes {
        std.sys.Stdio.write_out("H \${hop.route} \${hop.dispatch} \${hop.received} \${hop.started} \${hop.finished}\\n")?
    }`)
  const compiler=macCompiler
  const env={PATH:process.env.PATH,HOME:join(root,'.work/blood/home'),BLOOD_CALLS:'0'}
  for (const args of [['check'],['build','bless.main','-o','listener']])
    execFileSync(compiler,args,{cwd:source,env,stdio:'inherit'})
  return join(source,'listener')
}
