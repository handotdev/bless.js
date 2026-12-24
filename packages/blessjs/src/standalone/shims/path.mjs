import paths from 'path-browserify'

export const { basename, delimiter, dirname, extname, isAbsolute, join, normalize, parse, relative, resolve, sep } = paths

export function format(parts) {
  if (!parts || typeof parts !== 'object' || Array.isArray(parts)) throw new TypeError('Expected a path object.')
  const ext = parts.ext
  return paths.format(ext && !ext.startsWith('.') ? { ...parts, ext:'.' + ext } : parts)
}

export const posix = { basename, delimiter, dirname, extname, format, isAbsolute, join, normalize,
  parse, relative, resolve, sep }
posix.posix = posix
export default posix
