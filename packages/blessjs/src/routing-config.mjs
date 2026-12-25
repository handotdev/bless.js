import { lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { indexPatterns, parameters, pathname } from './match.mjs'

const file = 'vessel.config.json'
const internal = path => path === '/_bless' || path.startsWith('/_bless/')
const token = /\[(\.\.\.)?([A-Za-z_]\w*)\]/g
const targetLimit = 8192 // Blood HTTP TARGET_LIMIT
const unsafe = /[\x00-\x1f\x7f\\]|%(?:25)*(?:00|0a|0d)/i
const aliases = path => path.replace(/\/:([A-Za-z_]\w*)(\*)?(?=\/|$)/g,
  (_, name, rest) => rest ? '/[...' + name + ']' : '/[' + name + ']')

function invalid(message) {
  throw new Error(`${file}: ${message}`)
}

function keys(value, allowed, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(`${label} must be an object.`)
  for (const key of Object.keys(value))
    if (!allowed.includes(key)) invalid(`Unknown ${label} property "${key}". Expected ${allowed.join(' or ')}.`)
}

function redirect(value, index) {
  const label = `redirects[${index}]`
  keys(value, ['source', 'destination', 'permanent'], label)
  const { source, destination, permanent = false } = value
  if (typeof permanent !== 'boolean') invalid(`${label}.permanent must be a boolean.`)
  if (typeof source !== 'string' || !source.startsWith('/') || !pathname(source) || internal(source))
    invalid(`${label}.source must be an app path outside /_bless/.`)
  const pattern = aliases(source === '/' ? source : source.replace(/\/$/, ''))
  const names = new Set()
  const parts = pattern === '/' ? [] : pattern.slice(1).split('/')
  for (const [i, part] of parts.entries()) {
    if (/^[A-Za-z0-9_~-][A-Za-z0-9._~-]*$/.test(part)) continue
    const match = /^\[(\.\.\.)?([A-Za-z_]\w*)\]$/.exec(part)
    if (!match || (match[1] && i !== parts.length - 1))
      invalid(`${label}.source expects literals, [name] or a final [...name].`)
    if (names.has(match[2])) invalid(`Duplicate parameter in ${label}.source: ${part}.`)
    names.add(match[2])
  }

  // Validate the original path before URL parsing can hide dot segments.
  // No substitutions are permitted in the scheme, host or port.
  const bad = () => invalid(`${label}.destination must be a safe /path or absolute HTTP(S) URL without credentials.`)
  if (typeof destination !== 'string' || !destination.isWellFormed() || unsafe.test(destination) || /\s/.test(destination)) bad()
  const origin = /^https?:\/\/(?:\[[0-9a-f:]+\]|[a-z0-9._-]+)(?::\d+)?(?=[/?#]|$)/i.exec(destination)?.[0] ?? ''
  if (origin ? !URL.canParse(origin) : !destination.startsWith('/')) bad()
  const rest = destination.slice(origin.length)
  const path = rest.split(/[?#]/, 1)[0]
  const decoded = pathname(path || '/')
  if (!decoded || (!origin && internal(decoded))) bad()
  const template = aliases(path) + rest.slice(path.length)
  const literal = template.replace(token, part => {
    if (!parts.includes(part)) invalid(`${label}.destination uses undeclared parameter ${part}.`)
    return ''
  })
  if (/[\[\]]/.test(literal)) invalid(`Invalid parameter in ${label}.destination.`)
  return { source: pattern, destination: origin + template, permanent }
}

function limits(value) {
  if (value === undefined) return
  const valid = bytes => Number.isSafeInteger(bytes) && bytes >= 0
  if (valid(value)) return { '*':value }
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length)
    invalid('maxInitialJsBytes must be a nonnegative integer or a nonempty map of page routes to byte limits.')
  for (const [pattern,bytes] of Object.entries(value)) {
    if (pattern !== '*' && (!pattern.startsWith('/') || !pathname(pattern) || pattern.includes('?') || pattern.includes('#')))
      invalid('maxInitialJsBytes keys must be exact page patterns like "/blog/[slug]" or "*".')
    if (!valid(bytes)) invalid(`maxInitialJsBytes for ${pattern} must be a nonnegative integer.`)
  }
  return value
}

// Build limits are deliberately separate from request routing. Configuring
// a byte budget alone works with standalone and static builds.
export function readConfig(root) {
  const path = join(root, file)
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (!stat) return {}
  if (!stat.isFile()) invalid('Expected a regular file, not a directory or symlink.')
  const text = readFileSync(path, 'utf8')
  let config
  try { config = JSON.parse(text) } catch { invalid('Expected valid JSON.') }
  keys(config, ['redirects', 'trailingSlash', 'maxInitialJsBytes'], 'config')
  const budget = limits(config.maxInitialJsBytes)
  const { redirects = [], trailingSlash = 'ignore' } = config
  if (!['always', 'never', 'ignore'].includes(trailingSlash))
    invalid('trailingSlash must be "always", "never" or "ignore".')
  if (!Array.isArray(redirects)) invalid('redirects must be an array.')
  if (!redirects.length && trailingSlash === 'ignore') return {budget}
  const rules = redirects.map(redirect)
  const seen = new Set()
  for (const { source } of rules) {
    const shape = source.replace(token, '[$1]')
    if (seen.has(shape)) invalid(`Duplicate redirect source: ${source}.`)
    seen.add(shape)
  }
  return { routing:{redirects:rules,trailingSlash}, budget }
}

export function readRouting(root) {
  return readConfig(root).routing
}

// Compile once per build, outside the serializable manifest. Small tables
// continue to scan in declaration order.
export function prepareRouting(routing) {
  if (!routing?.redirects?.length) return routing
  const match = indexPatterns(routing.redirects, 'source')
  return match ? { ...routing, match } : routing
}

// Check the chain without forwarding intermediate queries. Seeing a rule twice
// also catches unbounded prefix expansion such as /[...p] -> /more/[...p].
function explicit({ redirects, match }, path) {
  let first, seen
  while (true) {
    let rule, params
    if (match) {
      const found = match(path)
      if (!found) return first
      rule = found.route
      params = found.params
    } else {
      rule = redirects.find(item => (params = parameters(item.source, path)))
      if (!rule) return first
    }
    const location = rule.destination.replace(token, (_, rest, name) =>
      rest ? params[name].map(encodeURIComponent).join('/') : encodeURIComponent(params[name]))
    if (location.length > targetLimit) return null
    const result = first ?? { location, status: rule.permanent ? 308 : 307 }
    if (!location.startsWith('/')) return result
    const next = pathname(location.split(/[?#]/, 1)[0])
    if (next === path) return first
    if (!next || internal(next)) return null
    seen ??= new Set()
    if (seen.has(rule)) return null
    seen.add(rule)
    first = result
    path = next
  }
}

export function routeRedirect(routing, target, path) {
  if (!routing || !path || internal(path) || unsafe.test(target)) return null
  const at = target.indexOf('?')
  const raw = at < 0 ? target : target.slice(0, at)
  const query = at < 0 ? '' : target.slice(at + 1)
  let result = routing.redirects?.length && explicit(routing, path)
  if (!result) {
    if (path === '/' || !routing.trailingSlash || routing.trailingSlash === 'ignore') return null
    const slash = routing.trailingSlash === 'always' && !/\.[^/]+$/.test(path)
    if (slash === raw.endsWith('/')) return null
    result = { location: slash ? raw + '/' : raw.slice(0, -1), status: 308 }
  }
  let { location, status } = result
  if (query) {
    const hash = location.indexOf('#')
    const before = hash < 0 ? location : location.slice(0, hash)
    const separator = !before.includes('?') ? '?' : /[?&]$/.test(before) ? '' : '&'
    location = before + separator + query + location.slice(before.length)
  }
  location = location.replace(/[^\x21-\x7e]/gu, encodeURIComponent)
  return location.length <= targetLimit ? { location, status } : null
}
