import { existsSync, watch, readdirSync } from 'node:fs'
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
  let timer, building, pending = false, closed = false
  async function compile() {
    do {
      pending = false
      const start = performance.now()
      try {
        const next = await builder.run()
        if (closed) return
        await onBuild(next, changes)
        changes.notify(next.id)
        console.log(`  Updated in ${Math.round(performance.now() - start)} ms`)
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
  function schedule() {
    if (closed) return
    if (building) { pending = true; return }
    clearTimeout(timer)
    timer = setTimeout(() => { building = compile().finally(() => { building = undefined }) }, 8)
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
      watchers.set(name, watch(join(root, name), { recursive: true }, (_, file) => {
        if (!file || (!file.startsWith('.') && !/\.tsbuildinfo$|\.sqlite(?:-.+)?$/.test(file))) schedule()
      }))
    }
  }
  try {
    const initial = await builder.run()
    await onBuild(initial, changes)
    changes.notify(initial.id)
    attach()
    watchers.set('', watch(root, { recursive: false }, (_, file) => {
      if (!file || file.startsWith('.') || file.includes('/') || file.endsWith('.tsbuildinfo')) return
      attach()
      if (/^(app|lib|public|components)$|\.[cm]?[jt]sx?$|^tsconfig\.json$/.test(file)) schedule()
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
