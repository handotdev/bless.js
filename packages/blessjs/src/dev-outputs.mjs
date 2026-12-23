import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { mime } from './assets.mjs'

// esbuild returns the complete browser and server graphs. Keep only the latest
// browser bytes. Node's ordinary file loader gets the requested server entries
// and their dependencies, including lazy chunks, on first use.
export function devOutputs(root, dir, results, previous) {
  mkdirSync(join(dir, 'server'), { recursive: true })
  const name = file => relative(dir, resolve(root, file))
  const browser = new Map(results[0].outputFiles.map(f => [name(f.path), f.contents]))
  const server = new Map(results[1].outputFiles.map(f => [name(f.path), f.contents]))
  const imports = new Map()
  for (const [file, details] of Object.entries(results[1].metafile.outputs)) {
    imports.set(name(file), details.imports.filter(dep => !dep.external).map(dep => name(dep.path)))
  }
  const sizes = new Map()
  return {
    root, browser, sizes,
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
        const target = join(dir,file)
        if (!existsSync(target)) writeFileSync(target,server.get(file),{ mode:0o600 })
        server.delete(file)
        for (const dep of imports.get(file) ?? []) pending.add(dep)
      }
    }
  }
}
