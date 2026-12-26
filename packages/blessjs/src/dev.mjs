import { existsSync, watch, readdirSync, lstatSync } from 'node:fs'
import { join } from 'node:path'
import { compiler, diagnostic } from './build.mjs'
import { buildHint, buildIssues, recoverableBuild } from './dev-issues.mjs'
import { json } from './responses.mjs'

// macOS batches directory events. Keep low-latency watches on a bounded
// set of active inputs too. Directory watchers still handle discovery.
function inputWatches(root, schedule) {
  const start = process.platform === 'darwin' ? BigInt(Date.now()) * 1000000n : 0n
  const files = new Map()
  const folders = new Map()
  const edited = new Set()
  function remove(file) {
    files.get(file)?.watcher?.close()
    files.delete(file)
    edited.delete(file)
  }
  function stat(file) {
    try { return lstatSync(join(root, file), { bigint: true }) } catch {}
  }
  function version(info) { return [info.ino, info.ctimeNs, info.mtimeNs, info.size].join(':') }
  function duplicate(file) {
    let entry = files.get(file)
    if (!entry && !start) return false
    const info = stat(file)
    // FSEvents can deliver a checkout's creation batch after the first
    // render. An unchanged entry older than the initial build has already
    // been read. Never suppress missing files or inode replacements.
    if (start && info && (!entry || entry.inode === info.ino) &&
        info.ctimeNs < start && info.mtimeNs < start) return true
    if (!entry) return false
    if (!info?.isFile()) {
      if (!entry.watcher) return true
      remove(file)
      // Keep the name while a missing input prevents a successful build.
      // Recreating it must attach a watcher and record the version in the
      // same event, before another folder notification can race a refresh.
      files.set(file, {})
      return false
    }
    if (info.ino !== entry.inode) {
      // Atomic saves replace the inode. Reattach before rebuilding and
      // coalesce the later directory event for the same version.
      remove(file)
      entry = install(file, info)
      if (!entry) return false
    }
    const next = version(info)
    if (entry.last === next) return true
    entry.last = next
    edited.add(file)
    return false
  }
  function install(file, info) {
    if (!info?.isFile()) return
    try {
      const watcher = watch(join(root, file), event => {
        if (files.get(file)?.watcher === watcher && !duplicate(file)) schedule(event !== 'change')
      })
      watcher.on('error', () => { if (files.get(file)?.watcher === watcher) remove(file) })
      const entry = { watcher, inode:info.ino }
      files.set(file, entry)
      return entry
    } catch { /* Directory watching remains active. */ }
  }
  function detach(folder) {
    folders.get(folder)?.watcher.close()
    folders.delete(folder)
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
    sync({direct, shared}) {
      for (const file of files.keys()) if (!direct.has(file)) remove(file)
      for (const file of direct) if (!files.get(file)?.watcher) install(file, stat(file))
      for (const folder of folders.keys()) if (!shared.has(folder)) detach(folder)
      for (const [folder, inputs] of shared) {
        if (folders.has(folder)) { folders.get(folder).inputs = inputs; continue }
        const watcher = watch(join(root,folder), (event, name) => {
          const entry = folders.get(folder)
          if (entry?.watcher !== watcher) return
          if (!name) return schedule(false)
          const file = join(folder,name)
          if (entry.inputs.has(file) && !duplicate(file)) schedule(false)
        })
        watcher.on('error', () => {
          if (folders.get(folder)?.watcher === watcher) { detach(folder); schedule(false) }
        })
        folders.set(folder,{watcher,inputs})
      }
    },
    duplicate,
    close() {
      for (const file of files.keys()) remove(file)
      for (const folder of folders.keys()) detach(folder)
    }
  }
}

function notifications() {
  const waiting = new Set()
  let previous
  const hints = new Map()
  const changes = {
    id: '', error: '', issues: [], closed: false,
    notify(id, issues = [], manifest) {
      previous = changes.id
      hints.clear()
      // The old prediction map remains valid on a plain edit, but its
      // module hashes no longer do. Only offer new URLs on that exact
      // transition. A structural change or missing generation falls back.
      if (manifest) for (const route of manifest.routes)
        if (route.browser) hints.set(route.id, { id:route.id, modules:route.browser.modules })
      changes.id = id
      changes.error = issues.length ? buildHint(issues[0]) : ''
      changes.issues = issues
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
        json(req, res, 200, { id: changes.id, error: changes.error, issues: changes.issues, closed: changes.closed, hint })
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
  const inputs = inputWatches(root, schedule)
  const active = new Set()
  const known = new Set()
  let rootInputs
  function remember(manifest) {
    rootInputs = manifest.memory.rootInputs
    inputs.sync(manifest.memory)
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
  function report(error) {
    const message = diagnostic(error)
    console.error(`  ${message}`)
    return buildIssues(error, known)
  }
  async function compile() {
    do {
      // Merge simultaneous cold visits. File saves use the watcher debounce.
      if (!dirty) await new Promise(resolve=>setImmediate(resolve))
      if (!inputs.ready()) {
        // A busy editor may pause between truncating and writing. Only
        // defer while a changed input is empty. After 94 ms of scheduled
        // delays, treat a persistently empty file as a deliberate edit.
        for (const delay of [2, 4, 8, 16, 32, 32]) {
          await new Promise(resolve=>setTimeout(resolve, delay))
          if (closed) return
          if (inputs.ready()) break
        }
        inputs.ready(false)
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
          changes.notify(next.id, [], inspect ? undefined : next)
          console.log(`  Updated in ${Math.round(performance.now() - start)} ms`)
        }
      } catch (error) {
        changes.notify(Date.now().toString(16), report(error))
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
        if (file && inputs.duplicate(join(name, file))) return
        // Only a plain edit to an existing source file can reuse discovery.
        // Route creation, renames, removals, links, public assets, directory
        // events and unknown events recheck the entire tree.
        if (!file || event!=='change' || name==='public') return schedule()
        const path = join(name,file)
        if (name==='app' && /\/(?:(?:page|layout|404|error)\.tsx|route\.ts)$/.test(path) && !known.has(path)) return schedule()
        try { schedule(!lstatSync(join(root,path)).isFile()) }
        catch { schedule() }
      }))
    }
  }
  function closeWatchers() {
    closed = true
    unschedule()
    for (const watcher of watchers.values()) watcher.close()
    inputs.close()
    changes.close()
  }
  try {
    let initial, failure
    try {
      initial = await builder.run(active)
    } catch (error) {
      if (!recoverableBuild(error)) throw error
      initial = builder.fallback()
      failure = error
    }
    remember(initial)
    changes.notify(initial.id, failure && report(failure))
    await onBuild(initial, changes)
    attach()
    watchers.set('', watch(root, { recursive: false }, (event, file) => {
      if (!file) { attach(); return schedule() }
      if (file.includes('/') || file.endsWith('.tsbuildinfo')) return
      if (inputs.duplicate(file)) return
      if (event === 'rename') attach()
      if (file === 'vessel.config.json' || rootInputs.has(file)) return schedule(false)
      if (file.startsWith('.')) return
      // An unresolved or malformed new input is absent from the last good
      // graph. Retry on creation and correction, but never watch output logs.
      if ((changes.error && (event === 'rename' || /\.(?:css|json|txt)$/.test(file))) ||
          /^(app|lib|public|components)$|\.[cm]?[jt]sx?$|^tsconfig\.json$/.test(file)) schedule()
    }))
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
