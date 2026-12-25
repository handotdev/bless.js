import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { mime } from './assets.mjs'
import { browserLocation, sourceLocation } from './dev-diagnostics.mjs'

// An undo can produce the exact URL of a retired chunk. Importing that URL
// would return its cached module without running React Refresh registration.
// Only that case (or a full history) needs a second, browser-only build.
// Keeping the epoch in registrations also refreshes nested components moved
// into a shared chunk. The stable React family IDs never change.
export function refreshHistory(limit = 4096) {
  const retired = new Set()
  let live = new Set()
  const scripts = graph => new Set(Object.keys(graph.outputs).filter(name => name.endsWith('.js')))
  return {
    epoch: Date.now(),
    reuses(graph) {
      const next = scripts(graph)
      for (const name of live) if (!next.has(name)) retired.add(name)
      if (retired.size < limit && ![...next].some(name => retired.has(name))) {
        live = next
        return false
      }
      this.epoch++
      retired.clear()
      live.clear()
      return true
    },
    reset(graph) { live = scripts(graph) }
  }
}

// esbuild returns the complete browser and server graphs. Keep only the latest
// browser bytes. Node's ordinary file loader gets the requested server entries
// and their dependencies, including lazy chunks, on first use.
export function devOutputs(root, dir, results, previous, references = new Map()) {
  mkdirSync(join(dir, 'server'), { recursive: true })
  const name = file => relative(dir, resolve(root, file))
  // Maps are never browser assets. Keep only JS maps, separate from the
  // public bytes and from the graph used to build the asset manifest.
  const browser = new Map(), clientMaps = new Map()
  for (const { path, contents } of results[0].outputFiles) {
    if (!path.endsWith('.map')) browser.set(name(path), contents)
    else {
      if (path.endsWith('.js.map')) clientMaps.set(name(path), contents)
      delete results[0].metafile.outputs[relative(root, path)]
    }
  }
  const server = new Map(results[1].outputFiles.map(f => [name(f.path), f.contents]))
  // Track all root imports plus a bounded subset of active project scripts
  // for the lower-latency macOS file watchers.
  const rootInputs = new Set()
  const scripts = new Set()
  for (const {metafile} of results) {
    for (const path of Object.keys(metafile.inputs)) {
      if (!path.includes('/')) rootInputs.add(path.split(/[?#]/,1)[0])
      if (process.platform === 'darwin' && scripts.size < 64 &&
          /^[^./][^:?#]*\.[cm]?[jt]sx?$/.test(path) && !path.includes('node_modules/'))
        scripts.add(path)
    }
  }
  const imports = new Map()
  for (const [file, details] of Object.entries(results[1].metafile.outputs)) {
    imports.set(name(file), details.imports.filter(dep => !dep.external).map(dep => name(dep.path)))
  }
  const sizes = new Map()
  let readers = 0, retired = false
  const retained = new Set()
  function retain(file) {
    if (retained.has(file)) return
    if (!references.has(file)) writeFileSync(join(dir,file),server.get(file),{flag:'wx',mode:0o600})
    retained.add(file)
    references.set(file,(references.get(file) ?? 0) + 1)
  }
  function collect() {
    if (!retired || readers) return
    for (const file of retained) {
      const count = references.get(file) - 1
      if (count) references.set(file,count)
      else {
        rmSync(join(dir,file),{force:true})
        references.delete(file)
      }
    }
    retained.clear()
  }
  return {
    root, browser, sizes, rootInputs, scripts,
    locate: sourceLocation(root, dir, server, results[1].metafile.inputs),
    locateBrowser: browserLocation(root, dir, clientMaps, results[0].metafile.inputs, browser),
    // Current and draining requests may share an unchanged dependency.
    // Transfer those references before retiring the prior generation.
    activate() {
      for (const file of references.keys()) if (server.has(file)) retain(file)
    },
    begin() { readers++ },
    end() { readers--; collect() },
    retire() { retired = true; collect() },
    asset(path, file) {
      const contents = browser.get(file)
      const entry = { path, kind:'asset', file, type:mime(file), bytes:contents.length, cache:'no-store' }
      if (file.endsWith('.js')) {
        entry.gzip = previous?.get(file) ?? gzipSync(contents, { level:6 }).length
        sizes.set(file, entry.gzip)
      }
      return entry
    },
    prepare(entries) {
      const pending = new Set(entries)
      for (const file of pending) {
        if (!server.has(file)) continue
        retain(file)
        server.delete(file)
        for (const dep of imports.get(file) ?? []) pending.add(dep)
      }
    }
  }
}
