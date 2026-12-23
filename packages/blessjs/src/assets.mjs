import { extname, join } from 'node:path'
import { createReadStream, readFileSync, statSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { pipeline } from 'node:stream/promises'

const types = {
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.avif': 'image/avif', '.webp': 'image/webp', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.pdf': 'application/pdf', '.wasm': 'application/wasm'
}
export const mime = file => types[extname(file).toLowerCase()] || 'application/octet-stream'
export const cacheFor = kind => kind === 'asset' ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate'

export function inventory(path, kind, file, directory, dev) {
  const absolute = join(directory, file)
  const bytes = statSync(absolute).size
  const type = mime(path)
  const entry = { path, kind, file, type, bytes, cache: dev ? 'no-store' : cacheFor(kind) }
  if (!dev && bytes < 16 * 1024 * 1024 && /^(text\/|application\/(json|xml)|image\/svg)/.test(type)) {
    const compressed = gzipSync(readFileSync(absolute), { level: 6 })
    entry.gzip = compressed.length
    if (bytes >= 1024 && compressed.length < bytes) {
      entry.compressed = file + '.bless-gzip'
      writeFileSync(join(directory, entry.compressed), compressed)
    }
  }
  return entry
}

export function acceptsGzip(value = '') {
  return value.split(',').some(coding => {
    const [name, ...parts] = coding.trim().toLowerCase().split(';')
    return name.trim() === 'gzip' && parts.every(part => !/^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(part))
  })
}

export function staticStore(directory, entries, preload) {
  let budget = 32 * 1024 * 1024
  const table = new Map()
  for (const entry of entries) {
    const file = join(directory, entry.file)
    const bytes = entry.bytes + (entry.compressed ? entry.gzip : 0)
    const slot = { ...entry, file, zipped: entry.compressed ? join(directory, entry.compressed) : undefined }
    if (preload && entry.bytes <= 2 * 1024 * 1024 && budget >= bytes) {
      slot.raw = readFileSync(file)
      if (slot.zipped) slot.gz = readFileSync(slot.zipped)
      budget -= bytes
    }
    table.set(entry.path, slot)
  }
  return table
}

export async function serveStatic(req, res, entry) {
  const gzip = entry.zipped && acceptsGzip(req.headers['accept-encoding'])
  res.setHeader('Content-Type', entry.type)
  res.setHeader('Cache-Control', entry.cache)
  if (entry.zipped) res.setHeader('Vary', 'Accept-Encoding')
  if (gzip) res.setHeader('Content-Encoding', 'gzip')
  res.setHeader('Content-Length', gzip ? entry.gzip : entry.bytes)
  if (req.method === 'HEAD') return res.end()
  const body = gzip ? entry.gz : entry.raw
  if (body) return res.end(body)
  await pipeline(createReadStream(gzip ? entry.zipped : entry.file), res)
}
