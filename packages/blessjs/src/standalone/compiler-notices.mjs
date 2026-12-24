import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import { join, resolve } from 'node:path'

// Keep package attribution beside the exact compiled binary. The browser
// graph can include dependencies (e.g. scheduler) absent from the renderer.
export function packageNotices(root, inputs) {
  const packages = new Set()
  const unique = new Map()
  for (const file of inputs) {
    if (file.startsWith('bless-style:')) continue
    const directory = resolve(root,file).match(/^.*\/node_modules\/((?:@[^/]+\/)?[^/]+)(?=\/)/)?.[0]
    if (!directory || packages.has(directory)) continue
    packages.add(directory)
    const pkg = JSON.parse(readFileSync(join(directory,'package.json'),'utf8'))
    if (pkg.name === 'blessjs') continue
    const {name,version,license} = pkg
    const files = readdirSync(directory).sort().filter(name =>
      /^(?:licen[cs]e|copying|notice)(?:[.-]|$)/i.test(name) &&
      lstatSync(join(directory,name)).isFile())
    const text = files.map(file=>readFileSync(join(directory,file),'utf8').trimEnd()).join('\n\n')
    const item = { name,version,license:license ?? null,text }
    unique.set(JSON.stringify(item),item)
  }
  const key = item => `${item.name}@${item.version}`
  return Array.from(unique.values()).sort((a,b) => key(a)<key(b) ? -1 : key(a)>key(b) ? 1 : 0)
}
