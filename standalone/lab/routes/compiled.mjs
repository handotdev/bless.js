// Experimental adapter. Keep the same API, literal precedence, route
// objects, parameter names, null-prototype params and file order.
export function router(routes) {
  const literals = new Map()
  const groups = new Map()
  for (const route of routes) {
    if (!route.pattern.includes('[')) {
      literals.set(route.pattern, route)
      continue
    }
    const parts = route.pattern.split('/')
    const values = [], params = []
    for (let i = 1; i < parts.length; i++) {
      const part = parts[i]
      if (part[0] === '[') params.push([i, part.slice(1, -1)])
      else values.push([i, part])
    }
    if (!groups.has(parts.length)) groups.set(parts.length, [])
    const list = groups.get(parts.length)
    list.push({ id: list.length, route, parts, values, params })
  }
  const index = new Map()
  for (const [depth, rules] of groups) {
    let axis = 0
    let best = rules.length
    for (let i = 1; i < depth && best > 1; i++) {
      const counts = new Map()
      let max = 0, wild = 0
      for (const rule of rules) {
        const part = rule.parts[i]
        if (part[0] === '[') wild++
        else {
          const n = (counts.get(part) ?? 0) + 1
          counts.set(part, n)
          max = Math.max(max, n)
        }
        if (max + wild >= best) break
      }
      if (max + wild < best) {
        best = max + wild
        axis = i
      }
    }
    const any = [], exact = new Map()
    for (const rule of rules) {
      const part = rule.parts[axis]
      if (!axis || part[0] === '[') any.push(rule)
      else {
        if (!exact.has(part)) exact.set(part, [])
        exact.get(part).push(rule)
      }
    }
    index.set(depth, { axis, any, exact })
  }
  const empty = []
  return path => {
    const literal = literals.get(path)
    if (literal) return { route: literal, params: {} }
    if (path === '/' || path === '/_bless' || path.startsWith('/_bless/')) return null
    const parts = path.split('/')
    const group = index.get(parts.length)
    if (!group) return null
    const a = group.any, b = group.exact.get(parts[group.axis]) ?? empty
    let i = 0, j = 0
    rule: while (i < a.length || j < b.length) {
      const r = j === b.length || (i < a.length && a[i].id < b[j].id) ? a[i++] : b[j++]
      for (const [k,part] of r.values) if (parts[k] !== part) continue rule
      const params = Object.create(null)
      for (const [k,name] of r.params) params[name] = parts[k]
      return { route: r.route, params }
    }
    return null
  }
}
