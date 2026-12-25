import { existsSync, watch, readdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { compiler, diagnostic } from './build.mjs'
import { json } from './responses.mjs'
import { updated, err } from '../bin/terminal.mjs'

// macOS batches recursive directory events. Watch a bounded set of active
// scripts directly too. The tree watcher still handles discovery, atomic
// replacements and any file for which a direct watch isn't available.
function scriptWatches(root, schedule) {
  const files = new Map()
  const edited = new Set()
  function remove(file) {
    files.get(file)?.watcher.close()
    files.delete(file)
    edited.delete(file)
  }
  function stat(file) {
    try { return lstatSync(join(root, file), { bigint: true }) } catch {}
  }
  function version(info) { return [info.ino, info.ctimeNs, info.mtimeNs, info.size].join(':') }
  function duplicate(file, entry, info) {
    const next = version(info)
    if (entry.last === next) return true
    entry.last = next
    edited.add(file)
    return false
  }
  return {
    ready(waitForWrite = true) {
      // A file watch can see the truncation of an ordinary editor write.
      // Capture the version about to be read, before the builder starts.
      // An edit during compilation still schedules a follow-up build.
      for (const file of edited) {
        const entry = files.get(file)
        const info = stat(file)
        if (info?.ino !== entry.inode) continue
        if (waitForWrite && info.size === 0n) return false
        entry.last = version(info)
      }
      edited.clear()
      return true
    },
    sync(scripts) {
      for (const file of files.keys()) if (!scripts.has(file)) remove(file)
      for (const file of scripts) {
        if (files.has(file)) continue
        const initial = stat(file)
        if (!initial?.isFile()) continue
        try {
          const watcher = watch(join(root, file), event => {
            const entry = files.get(file)
            if (entry?.watcher !== watcher) return
            const now = stat(file)
            // A rename notification can follow a change to the same
            // inode. Keep its version so the later tree event coalesces.
            // Actual replacements still need a new direct watcher.
            if (now?.ino !== initial.ino) return remove(file)
            if (!duplicate(file, entry, now)) schedule(event !== 'change')
          })
          watcher.on('error', () => { if (files.get(file)?.watcher === watcher) remove(file) })
          files.set(file, { watcher, inode: initial.ino })
        } catch { /* Directory watching remains active. */ }
      }
    },
    duplicate(file) {
      const entry = files.get(file)
      if (!entry) return false
      const info = stat(file)
      if (info?.ino !== entry.inode) { remove(file); return false }
      return duplicate(file, entry, info)
    },
    close() { for (const file of files.keys()) remove(file) }
  }
}

function notifications() {
  const waiting = new Set()
  let previous
  const hints = new Map()
  const changes = {
    id: '', error: '', closed: false,
    notify(id, error = '', manifest) {
      previous = changes.id
      hints.clear()
      // The old prediction map remains valid on a plain edit, but its
      // module hashes no longer do. Only offer new URLs on that exact
      // transition. A structural change or missing generation falls back.
      if (manifest) for (const route of manifest.routes)
        if (route.browser) hints.set(route.id, { id:route.id, modules:route.browser.modules })
      changes.id = id
      changes.error = error
      for (const reply of [...waiting]) reply()
    },
    poll(req, res) {
      const params = new URL(req.url, 'http://localhost').searchParams
      const since = params.get('since')
      let timer
      function remove() {
        clearTimeout(timer)
        waiting.delete(reply)
      }
      function reply() {
        remove()
        const hint = since === previous ? hints.get(params.get('route')) : undefined
        json(req, res, 200, { id: changes.id, error: changes.error, closed: changes.closed, hint })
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
  const scripts = scriptWatches(root, schedule)
  const active = new Set()
  const known = new Set()
  let rootInputs
  function remember(manifest) {
    rootInputs = manifest.memory.rootInputs
    scripts.sync(manifest.memory.scripts)
    known.clear()
    for (const route of manifest.routes) {
      known.add(route.file)
      for (const layout of route.layouts) known.add(layout)
    }
    for (const file of active) if (!known.has(file)) active.delete(file)
  }
  let scan = false
  let timer, immediate, building, pending = false, dirty = false, closed = false
  function unschedule() {
    clearTimeout(timer)
    clearImmediate(immediate)
  }
  async function compile() {
    do {
      // Merge simultaneous cold visits. File saves use the watcher debounce.
      if (!dirty) await new Promise(resolve=>setImmediate(resolve))
      if (!scripts.ready()) {
        // A busy editor may pause between truncating and writing. Only
        // defer while a changed script is empty. After 94 ms of scheduled
        // delays, treat a persistently empty file as a deliberate edit.
        for (const delay of [2, 4, 8, 16, 32, 32]) {
          await new Promise(resolve=>setTimeout(resolve, delay))
          if (closed) return
          if (scripts.ready()) break
        }
        scripts.ready(false)
      }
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
          const recovered = !!changes.error
          changes.notify(next.id, '', inspect ? undefined : next)
          updated(Math.round(performance.now() - start), recovered)
        }
      } catch (error) {
        const message = diagnostic(error)
        // The terminal gets source locations. Only a bounded, framework-owned
        // description is public. Source text and compiler dumps stay local.
        if (err.interactive) err.error(message, 'Build failed')
        else console.error(`  ${message}`)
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
    unschedule()
    return launch()
  }
  function schedule(structural = true) {
    if (closed) return
    scan ||= structural
    dirty = true
    if (building) { pending = true; return }
    unschedule()
    // Coalesce ordinary writes in the same turn. Keep the longer delay
    // for structural edits and recovery. ready() still guards truncation.
    if (scan || changes.error) timer = setTimeout(launch, 8)
    else immediate = setImmediate(launch)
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
        if (file && scripts.duplicate(join(name, file))) return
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
  function closeWatchers() {
    closed = true
    unschedule()
    for (const watcher of watchers.values()) watcher.close()
    scripts.close()
    changes.close()
  }
  try {
    const initial = await builder.run(active)
    await onBuild(initial, changes)
    attach()
    watchers.set('', watch(root, { recursive: false }, (event, file) => {
      if (!file) { attach(); return schedule() }
      if (file.includes('/') || file.endsWith('.tsbuildinfo')) return
      if (scripts.duplicate(file)) return
      if (event === 'rename') attach()
      if (rootInputs.has(file)) return schedule(false)
      if (file.startsWith('.')) return
      // An unresolved or malformed new input is absent from the last good
      // graph. Retry on creation and correction, but never watch output logs.
      if ((changes.error && (event === 'rename' || /\.(?:css|json|txt)$/.test(file))) ||
          /^(app|lib|public|components)$|\.[cm]?[jt]sx?$|^tsconfig\.json$/.test(file)) schedule()
    }))
    remember(initial)
    changes.notify(initial.id)
  } catch (error) {
    closeWatchers()
    await builder.dispose()
    throw error
  }
  return async () => {
    closeWatchers()
    await building
    await builder.dispose()
  }
}
