import { existsSync, watch, readdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { compiler, diagnostic } from './build.mjs'
import { json } from './responses.mjs'

function notifications() {
  const waiting = new Set()
  const changes = {
    id: '', error: '', closed: false,
    notify(id, error = '') {
      changes.id = id
      changes.error = error
      for (const reply of [...waiting]) reply()
    },
    poll(req, res) {
      const since = new URL(req.url, 'http://localhost').searchParams.get('since')
      let timer
      function remove() {
        clearTimeout(timer)
        waiting.delete(reply)
      }
      function reply() {
        remove()
        json(req, res, 200, { id: changes.id, error: changes.error, closed: changes.closed })
      }
      if (changes.closed || since !== changes.id) return reply()
      timer = setTimeout(reply, 4000)
      waiting.add(reply)
      res.once('close', remove)
    },
    close() { changes.closed = true; for (const reply of [...waiting]) reply() }
  }
  return changes
}

export async function development(root, directory, onBuild) {
  const builder = compiler(root, directory, true)
  const changes = notifications()
  const watchers = new Map()
  const active = new Set()
  const known = new Set()
  let rootInputs
  function remember(manifest) {
    rootInputs = manifest.memory.rootInputs
    known.clear()
    for (const route of manifest.routes) {
      known.add(route.file)
      for (const layout of route.layouts) known.add(layout)
    }
    for (const file of active) if (!known.has(file)) active.delete(file)
  }
  let scan = false
  let timer, building, pending = false, dirty = false, closed = false
  async function compile() {
    do {
      // Merge simultaneous cold visits. File saves use the watcher debounce.
      if (!dirty) await new Promise(resolve=>setImmediate(resolve))
      if (closed) return
      const refresh = dirty || !!changes.error
      const inspect = scan || !!changes.error
      scan = false
      dirty = false
      pending = false
      const start = performance.now()
      try {
        const next = await builder.run(active,inspect)
        if (closed) return
        await onBuild(next, changes, !refresh)
        remember(next)
        if (refresh) {
          changes.notify(next.id)
          console.log(`  Updated in ${Math.round(performance.now() - start)} ms`)
        }
      } catch (error) {
        const message = diagnostic(error)
        // The terminal gets source locations. Only a bounded, framework-owned
        // description is public. Source text and compiler dumps stay local.
        console.error(`  ${message}`)
        const hint = message.startsWith('Ambiguous route') || message.startsWith('Invalid segment')
          ? message : 'Build failed. Check the terminal for the file and suggested fix. Save to retry.'
        changes.notify(Date.now().toString(16), hint)
      }
    } while (pending && !closed)
  }
  function launch() {
    if (!building) building = compile().finally(()=>{building=undefined})
    return building
  }
  changes.ensure = file=>{
    if (closed) return
    if (!active.has(file)) { active.add(file); pending = true }
    clearTimeout(timer)
    return launch()
  }
  function schedule(structural = true) {
    if (closed) return
    scan ||= structural
    dirty = true
    if (building) { pending = true; return }
    clearTimeout(timer)
    timer = setTimeout(launch, 8)
  }
  function attach() {
    const dirs = new Set(readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() &&
      !d.name.startsWith('.') && !['node_modules','dist','coverage'].includes(d.name)).map(d => d.name))
    for (const [name, watcher] of watchers) if (name && !dirs.has(name)) {
      watcher.close()
      watchers.delete(name)
    }
    for (const name of dirs) {
      if (watchers.has(name) || !existsSync(join(root, name))) continue
      watchers.set(name, watch(join(root, name), { recursive: true }, (event, file) => {
        if (file && (file.startsWith('.') || /\.tsbuildinfo$|\.sqlite(?:-.+)?$/.test(file))) return
        // Only a plain edit to an existing source file can reuse discovery.
        // Route creation, renames, removals, links, public assets, directory
        // events and unknown events recheck the entire tree.
        if (!file || event!=='change' || name==='public') return schedule()
        const path = join(name,file)
        if (name==='app' && /\/(?:(?:page|layout)\.tsx|route\.ts)$/.test(path) && !known.has(path)) return schedule()
        try { schedule(!lstatSync(join(root,path)).isFile()) }
        catch { schedule() }
      }))
    }
  }
  try {
    const initial = await builder.run(active)
    await onBuild(initial, changes)
    remember(initial)
    changes.notify(initial.id)
    attach()
    watchers.set('', watch(root, { recursive: false }, (event, file) => {
      if (!file) { attach(); return schedule() }
      if (file.includes('/') || file.endsWith('.tsbuildinfo')) return
      if (event === 'rename') attach()
      if (rootInputs.has(file)) return schedule(false)
      if (file.startsWith('.')) return
      // An unresolved or malformed new input is absent from the last good
      // graph. Retry on creation and correction, but never watch output logs.
      if ((changes.error && (event === 'rename' || /\.(?:css|json|txt)$/.test(file))) ||
          /^(app|lib|public|components)$|\.[cm]?[jt]sx?$|^tsconfig\.json$/.test(file)) schedule()
    }))
  } catch (error) { await builder.dispose(); throw error }
  return async () => {
    closed = true
    clearTimeout(timer)
    for (const watcher of watchers.values()) watcher.close()
    changes.close()
    await building
    await builder.dispose()
  }
}
