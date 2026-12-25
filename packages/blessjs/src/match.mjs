// The browser receives patterns and chunk URLs, never filesystem paths.
export function pathname(target) {
  if (!target.startsWith('/') || target.includes('#')) return null
  const end = target.indexOf('?')
  const raw = end === -1 ? target : target.slice(0, end)
  if (/%2f/i.test(raw)) return null
  let path
  try { path = raw.includes('%') ? decodeURIComponent(raw) : raw } catch { return null }
  if (/[\u0000-\u001f\u007f\\]|\/\/|(?:^|\/)\.{1,2}(?:\/|$)/.test(path)) return null
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path
}

export function parameters(pattern, path) {
  if (pattern === path && !pattern.includes('[')) return {}
  if (!pattern.includes('[') || path === '/') return null
  return matchSegments(pattern.split('/'), path.split('/'))
}

function matchSegments(rule, segments) {
  if (segments.length < rule.length || (segments.length > rule.length && !rule.at(-1).startsWith('[...'))) return null
  const params = Object.create(null)
  for (let i = 1; i < rule.length; i++) {
    const part = rule[i]
    if (part.startsWith('[...')) {
      if (i !== rule.length - 1 || !segments[i]) return null
      params[part.slice(4, -1)] = segments.slice(i)
    } else if (part[0] === '[') params[part.slice(1, -1)] = segments[i]
    else if (part !== segments[i]) return null
  }
  return params
}

export function router(routes, makeIndex) {
  const literals = new Map(), dynamic = []
  for (const route of routes) {
    if (route.special) continue
    if (route.pattern.includes('[')) dynamic.push(route)
    else literals.set(route.pattern, route)
  }
  const indexed = makeIndex?.(dynamic)
  return path => {
    if (path === '/_bless' || path.startsWith('/_bless/')) return null
    const literal = literals.get(path)
    if (literal) return { route: literal, params: {} }
    if (indexed) return indexed(path)
    for (const route of dynamic) {
      const params = parameters(route.pattern, path)
      if (params) return { route, params }
    }
    return null
  }
}

// Keep the small router for ordinary apps. For large tables every dynamic
// route goes into one bucket, keyed by a literal it must match. Prefer the
// shortest bucket so even routes sharing a long prefix can be separated.
export function serverRouter(routes) {
  return router(routes, indexPatterns)
}

// Page routing handles literals first. Redirects instead pass the whole table
// here, since an earlier wildcard can take precedence over an exact path.
export function indexPatterns(routes, field = 'pattern') {
  if (routes.length < 16) return
  const positions = new Map()
  let literals
  for (const [order, route] of routes.entries()) {
    const pattern = route[field]
    if (!pattern.includes('[')) {
      literals ??= new Map()
      if (!literals.has(pattern)) literals.set(pattern, { route, order })
      continue
    }
    const parts = pattern.split('/')
    // Position zero is the empty segment before the leading slash. It
    // always matches, including for patterns composed only of parameters.
    let position = 0, shortest = Infinity
    for (let i = 1; i < parts.length; i++) {
      if (parts[i].startsWith('[')) continue
      const size = positions.get(i)?.get(parts[i])?.length ?? 0
      if (size < shortest) { position = i; shortest = size }
      if (!size) break
    }
    if (!positions.has(position)) positions.set(position, new Map())
    const index = positions.get(position), key = parts[position]
    if (!index.has(key)) index.set(key, [])
    index.get(key).push({ route, order, parts })
  }

  return path => {
    const literal = literals?.get(path)
    let best = literal?.order ?? Infinity
    let result = literal ? { route: literal.route, params: {} } : null
    if (!positions.size || path === '/' || !best) return result
    const parts = path.split('/')
    // Buckets are individually in manifest order. Only an earlier match
    // can displace the winner, regardless of bucket iteration order.
    for (const [position, index] of positions) {
      const candidates = index.get(parts[position])
      if (!candidates) continue
      for (const { route, order, parts: rule } of candidates) {
        if (order >= best) break
        const params = matchSegments(rule, parts)
        if (params) { best = order; result = { route, params }; break }
      }
    }
    return result
  }
}
