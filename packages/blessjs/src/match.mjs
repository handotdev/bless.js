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
  const segments = path.split('/')
  const rule = pattern.split('/')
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

export function router(routes) {
  const literals = new Map(), dynamic = []
  for (const route of routes) {
    if (route.special) continue
    if (route.pattern.includes('[')) dynamic.push(route)
    else literals.set(route.pattern, route)
  }
  return path => {
    if (path === '/_bless' || path.startsWith('/_bless/')) return null
    if (literals.has(path)) return { route: literals.get(path), params: {} }
    for (const route of dynamic) {
      const params = parameters(route.pattern, path)
      if (params) return { route, params }
    }
    return null
  }
}
