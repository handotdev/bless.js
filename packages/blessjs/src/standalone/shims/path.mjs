export function dirname(path) {
  if (typeof path !== 'string') throw new TypeError('Expected a path string.')
  let end = path.length
  while (end && path[end - 1] === '/') end--
  const index = path.lastIndexOf('/', end - 1)
  if (index <= 0) return path.startsWith('/') ? '/' : '.'
  if (index === 1 && path[0] === '/') return '//'
  return path.slice(0, index)
}
