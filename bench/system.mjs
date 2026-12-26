import { spawn, execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from "node:fs"
import { createHash } from "node:crypto"
import { connect, createServer } from "node:net"
import { cpus, arch, platform, release, totalmem, loadavg } from "node:os"
import { dirname, join, relative } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { appPath, bench, root } from "./fixture.mjs"
import { round } from "./http.mjs"

const tmp = join(bench, ".tmp")
const localHome = join(tmp, "home")
const active = new Set()
const meter = join(tmp, "meter")
const binary = process.execPath
const path = [dirname(binary), "/usr/bin", "/bin", "/usr/sbin", "/sbin"].join(":")
const quiet = { PATH: path, LANG: "en_US.UTF-8", HOME: localHome, NEXT_TELEMETRY_DISABLED: "1", NO_COLOR: "1" }

function readVersion(base, name) {
  return JSON.parse(readFileSync(join(base, "node_modules", name, "package.json"))).version
}
export function sha(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex")
}
export function provenance(engines) {
  mkdirSync(localHome, { recursive: true })
  const host = {
    os: platform(), release: release(), arch: arch(), cpu: cpus()[0].model,
    cores: cpus().length, memory: totalmem(), node: process.version, loadAverage: loadavg(),
    power: "unknown", versions: {}, hashes: {}
  }
  if (platform() === "darwin") {
    host.macOS = execFileSync("sw_vers", ["-productVersion"], { encoding: "utf8" }).trim()
    try {
      const power = execFileSync("pmset", ["-g", "batt"], { encoding: "utf8" })
      host.power = power.match(/drawing from '(.+?)'/)?.[1] || "unknown"
      host.charging = power.match(/\d+%;\s+([^;]+)/)?.[0]
    } catch {}
  }
  const names = ["react", "react-dom", "typescript", "@types/node", "@types/react", "@types/react-dom"]
  for (const name of [...names, "playwright", "esbuild"]) host.versions[name] = readVersion(root, name)
  host.versions.blessjs = JSON.parse(readFileSync(join(root, "packages/blessjs/package.json"))).version
  if (engines.includes("blood")) {
    host.versions.bloodCompilerPin = readFileSync(join(root, "native/blood.version"), "utf8").trim()
  }
  if (engines.includes("next")) {
    const dir = appPath("next")
    host.versions.next = readVersion(dir, "next")
    for (const name of names) {
      if (readVersion(dir, name) !== host.versions[name]) throw new Error("Control mismatch: " + name)
    }
    // App Router can use its own bundled React build even with matching package pins.
    const r = join(dir, "node_modules/next/dist/compiled/react/cjs/react.production.js")
    if (existsSync(r)) host.versions.bundledReact = /exports\.version\s*=\s*"([^"]+)"/.exec(readFileSync(r, "utf8"))?.[1] ?? "unknown"
  }
  const record = file => {
    if (existsSync(file)) host.hashes[relative(root, file)] = sha(file)
  }
  for (const file of ["package-lock.json", "packages/blessjs/package.json", "bench/next/package-lock.json", "bench/next/next.config.mjs",
    "bench/next/tsconfig.json", "bench/bless/tsconfig.json"]) record(join(root, file))
  const inventory = join(root,'artifacts/manifest.json')
  if (existsSync(inventory)) {
    record(inventory)
    const {framework,generator}=JSON.parse(readFileSync(inventory,'utf8'))
    for (const pkg of [framework,generator]) record(join(root,'artifacts',pkg.file))
  }
  if (engines.includes("blood")) {
    record(join(root, "native/bin/bless-" + platform() + "-" + arch()))
    record(join(root, "native/setup.sh"))
    record(join(root, "native/blood.version"))
    record(join(root, "native/build.sh"))
  }
  for (const dir of ["packages/blessjs/bin", "packages/blessjs/src", "bench", "bench/shared"]) {
    const dirpath = join(root, dir)
    for (const item of readdirSync(dirpath, { withFileTypes: true })) {
      if (item.isFile() && (dir !== "bench" || /\.(mjs|c)$/.test(item.name))) record(join(dirpath, item.name))
    }
  }
  return host
}

export function prepareMeter(output = meter) {
  if (platform() === "darwin") {
    execFileSync("clang", ["-Wall", "-O2", "-o", output, join(bench, "meter.c")])
    return "macOS proc_pidinfo, CPU in Mach ticks scaled to ms"
  }
  if (platform() !== "linux") throw new Error("Process-tree metrics require macOS or Linux")
  return "Linux /proc, CPU in scheduler ticks scaled to ms"
}

let ticks
function linuxSnapshot(pid) {
  ticks ??= Number(execFileSync("getconf", ["CLK_TCK"]))
  const sample = []
  function walk(id) {
    const dir = "/proc/" + id
    const stat = readFileSync(join(dir, "stat"), "utf8").split(") ").at(-1).split(" ")
    const cpu = (Number(stat[11]) + Number(stat[12])) * 1000 / ticks
    const rss = Number(/VmRSS:\s+(\d+)/.exec(readFileSync(join(dir, "status"), "utf8"))?.[1]) * 1024
    const fds = readdirSync(join(dir, "fd")).length
    sample.push([id, cpu, rss, fds])
    for (const thread of readdirSync(join(dir, "task"))) {
      const children = readFileSync(join(dir, "task", thread, "children"), "utf8").trim()
      if (children) for (const child of children.split(/\s+/)) walk(Number(child))
    }
  }
  walk(pid)
  return sample
}

export function snapshot(pid, output = meter) {
  const processes = platform() === "darwin"
    ? execFileSync(output, [String(pid)], { encoding: "utf8" }).trim().split("\n").map(row => row.split(" ").map(Number))
    : linuxSnapshot(pid)
  const sum = index => processes.reduce((total, row) => total + row[index], 0)
  return { processes, cpuMs: round(sum(1)), rssMiB: round(sum(2) / 1048576),
    fds: processes.some(row => row[3] < 0) ? null : sum(3) }
}

// Do process identification before warm-up. Keep only role -> PID in the
// report. Process arguments and local checkout paths need not be recorded.
export function identifyServer(server, output = meter) {
  const ids = snapshot(server.pid, output).processes.map(p=>p[0])
  if (!ids.includes(server.pid)) throw Error('Meter omitted the server parent')
  const listener = platform()==='darwin'
    ? Number(execFileSync('lsof',['-nP','-tiTCP:'+server.port,'-sTCP:LISTEN'],{encoding:'utf8'}).trim())
    : null
  if (server.engine!=='blood') {
    if (listener && !ids.includes(listener)) throw Error('Unexpected TCP owner')
    return { main:server.pid, ...(listener ? {listener} : {}) }
  }
  const command = pid => platform()==='darwin'
    ? execFileSync('ps',['-p',String(pid),'-o','command='],{encoding:'utf8'})
    : readFileSync('/proc/'+pid+'/cmdline','utf8').replaceAll('\0',' ')
  const render = ids.find(pid=>pid!==server.pid && /\/renderer\.mjs\s/.test(command(pid)))
  const accept = ids.find(pid => {
    const string = command(pid)
    const args = pid === server.pid ? '--supervise ' + server.port + ' ' : server.port + ' '
    return ['bless','vessel'].some(name => string.includes('/'+name+'-'+platform()+'-'+arch()+' '+args))
  })
  if (!render || !accept || render===accept || (listener && listener!==accept)) throw Error('Missing or incorrect Blood process role')
  return { supervisor:server.pid, listener:accept, renderer:render }
}

export function command(engine, action, port) {
  const args = engine === "next"
    ? [join(appPath(engine), "node_modules/next/dist/bin/next"), action]
    : [join(root, "packages/blessjs/bin/bless.mjs"), action]
  if (action !== "build") {
    args.push(...(engine === "next" ? ["--hostname", "127.0.0.1"] : ["--engine", engine]))
    args.push("--port", String(port))
  }
  return args
}

function launch(engine, action, port) {
  const cwd = appPath(engine)
  const args = command(engine, action, port)
  const logs = []
  const env = { ...quiet, NODE_ENV: action === "dev" ? "development" : "production" }
  const start = performance.now()
  const child = spawn(binary, args, { cwd, env, detached: true, stdio: ["ignore", "pipe", "pipe"] })
  active.add(child)
  for (const stream of [child.stdout, child.stderr]) {
    stream.on("data", chunk => {
      if (logs.length === 2000) logs.shift()
      logs.push(chunk.toString().replaceAll(root, "."))
    })
  }
  const closed = new Promise(resolve => {
    child.once("error", err => logs.push(err.message))
    child.once("close", (code, signal) => {
      active.delete(child)
      resolve({ code, signal, ms: round(performance.now() - start) })
    })
  })
  return { child, pid: child.pid, start, closed, log: () => logs.join(""), cwd: relative(root, cwd),
    argv: ["node", relative(root, args[0]), ...args.slice(1)] }
}

function killGroup(child, signal) {
  if (child.pid) try { process.kill(-child.pid, signal) } catch (err) { if (err.code !== "ESRCH") throw err }
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => {
  for (const child of active) killGroup(child, "SIGTERM")
  process.exitCode = signal === "SIGINT" ? 130 : 143
  setTimeout(() => {
    for (const child of active) killGroup(child, "SIGKILL")
    process.exit(process.exitCode)
  }, 2500).unref()
})

export function clean(engine) {
  const dir = appPath(engine)
  const files = [engine === "next" ? ".next" : ".bless", "tsconfig.tsbuildinfo"]
  for (const file of files) rmSync(join(dir, file), { recursive: true, force: true })
}

export async function build(engine, cold, expectTypeError = false) {
  if (cold) clean(engine)
  const task = launch(engine, "build")
  const timeout = setTimeout(() => killGroup(task.child, "SIGKILL"), 600000)
  const end = await task.closed
  clearTimeout(timeout)
  if (expectTypeError) {
    if (end.code === 0 || !/null.*not assignable.*string/i.test(task.log())) {
      throw new Error(engine + " did not report the strict-null type error\n" + task.log())
    }
  } else if (end.code !== 0) throw new Error(engine + " build failed\n" + task.log())
  return { engine: engine === "next" ? "next" : "bless", cold,
    code: end.code, ms: end.ms, cwd: task.cwd, argv: task.argv, log: task.log() }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const socket = createServer()
    socket.once("error", reject)
    socket.listen(0, "127.0.0.1", () => {
      const { port } = socket.address()
      socket.close(() => resolve(port))
    })
  })
}

function listening(port) {
  return new Promise(resolve => {
    const socket = connect(port, "127.0.0.1")
    socket.setTimeout(200)
    function done(ready) { socket.destroy(); resolve(ready) }
    socket.once("connect", () => done(true))
    socket.once("error", () => done(false))
    socket.once("timeout", () => done(false))
  })
}

async function stop(task) {
  const alreadyStopped = task.child.exitCode != null || task.child.signalCode != null
  if (!alreadyStopped) task.child.kill("SIGTERM")
  const forced = setTimeout(() => killGroup(task.child, "SIGKILL"), 4500)
  const end = await task.closed
  clearTimeout(forced)
  killGroup(task.child, "SIGKILL") // catch a descendant that detached its stdio
  if (alreadyStopped || end.signal === "SIGKILL") {
    throw new Error("Server did not shut down normally\n" + task.log())
  }
}

export async function withServer(engine, action, fn) {
  const port = await freePort()
  const task = launch(engine, action, port)
  const url = "http://127.0.0.1:" + port
  let failed
  try {
    while (!(await listening(port))) {
      if (!task.pid || task.child.exitCode != null || task.child.signalCode != null || performance.now() - task.start > 45000) {
        throw new Error("Server did not listen within 45 seconds or exited")
      }
      await delay(4)
    }
    return await fn({ ...task, engine, port, url, readyMs: round(performance.now() - task.start) })
  } catch (error) {
    failed = true
    throw new Error(`${engine} ${action} · ${error.message}\n${task.log().slice(-4000)}`, { cause: error })
  } finally {
    try { await stop(task) } catch (error) { if (!failed) throw error }
    if (!failed && await listening(port)) throw new Error("Server remained on loopback after stop")
  }
}
