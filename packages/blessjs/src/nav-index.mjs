import { router } from './match.mjs'

export function section(path) {
  const end = path.indexOf('/',1)
  return end<0 ? path.slice(1) : path.slice(1,end)
}

// A literal first segment always beats any root-level parameter. Therefore
// an entire literal section can move to its own file without changing order.
// A miss in that section must still check the global parameter patterns.
export function partition(entries, emit, limit = 8192) {
  const groups = new Map()
  for (const entry of entries) {
    const name = section(entry.pattern)
    if (!name || name.startsWith('[')) continue
    if (!groups.has(name)) groups.set(name,[])
    groups.get(name).push(entry)
  }
  const branches = new Map()
  for (const [prefix,items] of groups) {
    const content = JSON.stringify(items)
    if (content.length>limit) branches.set(prefix,emit(content))
  }
  if (!branches.size) return entries
  const root = entries.filter(entry=>!branches.has(section(entry.pattern)))
  for (const [prefix,url] of branches) root.push({prefix,url})
  return root
}

export function navigationIndex(entries, load) {
  const root = router(entries.filter(entry=>entry.pattern))
  const branches = new Map(entries.filter(e=>e.prefix).map(e=>[e.prefix,e.url]))
  const cache = new Map()
  return path => {
    const url = branches.get(section(path))
    if (!url) return root(path)
    if (!cache.has(url)) cache.set(url,load(url).then(router).catch(()=>{
      cache.delete(url)
      return null
    }))
    // undefined means the map could not be read. null is a verified miss.
    // Only the latter is safe to send as a client navigation request.
    return cache.get(url).then(match=> match ? match(path) ?? root(path) : undefined)
  }
}
