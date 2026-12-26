import { extname, join } from 'node:path'
import { readFileSync, lstatSync, fstatSync, writeFileSync, readSync, openSync, closeSync, constants } from 'node:fs'
import { open } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { pipeline } from 'node:stream/promises'

const types = {
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.md': 'text/markdown; charset=utf-8',
  '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.avif': 'image/avif', '.webp': 'image/webp', '.gif': 'image/gif',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.mp4': 'video/mp4', '.mp3': 'audio/mpeg', '.pdf': 'application/pdf', '.wasm': 'application/wasm'
}
export const mime = file => types[extname(file).toLowerCase()] || 'application/octet-stream'
export const cacheFor = kind => kind === 'asset' ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate'

// An unversioned public URL may keep the same byte count across two releases.
// Include its contents in build identity without buffering large media files.
function publicDigest(path, contents) {
  const hash = createHash('sha256')
  if (contents) return hash.update(contents).digest('hex')
  const descriptor = openSync(path, 'r')
  try {
    const chunk = Buffer.allocUnsafe(64 * 1024)
    let count
    while ((count = readSync(descriptor, chunk, 0, chunk.length, null))) hash.update(chunk.subarray(0, count))
    return hash.digest('hex')
  } finally { closeSync(descriptor) }
}
const identity = stat => [stat.dev,stat.ino,stat.mtimeNs,stat.size].join('/')

export function inventory(path, kind, file, directory, dev) {
  const absolute = join(directory, file)
  const stat = lstatSync(absolute, { bigint:true })
  if (!stat.isFile()) throw new Error(`Expected a regular file at ${file}. Copy its contents here before building.`)
  const bytes = Number(stat.size)
  const type = mime(path)
  const entry = { path, kind, file, type, bytes, cache: dev ? 'no-store' : cacheFor(kind) }
  let contents
  if (!dev && bytes < 16 * 1024 * 1024 && /^(text\/|application\/(json|xml)|image\/svg)/.test(type)) {
    contents = readFileSync(absolute)
    const compressed = gzipSync(contents, { level: 6 })
    entry.gzip = compressed.length
    if (bytes >= 1024 && compressed.length < bytes) {
      entry.compressed = file + '.bless-gzip'
      writeFileSync(join(directory, entry.compressed), compressed)
    }
  }
  if (kind === 'public') {
    if (dev) entry.identity = identity(stat)
    else entry.digest = publicDigest(absolute,contents)
  }
  return entry
}

export function acceptsGzip(value = '') {
  return value.split(',').some(coding => {
    const [name, ...parts] = coding.trim().toLowerCase().split(';')
    return name.trim() === 'gzip' && parts.every(part => !/^\s*q\s*=\s*0(?:\.0*)?\s*$/.test(part))
  })
}

export function fileIdentity(file, bytes) {
  const stat = lstatSync(file, { bigint:true })
  if (!stat.isFile() || Number(stat.size) !== bytes) throw new Error('Static file differs from the build manifest.')
  return identity(stat)
}

const preloadLimit = 2 * 1024 * 1024

export function readSlice(fd, start, bytes) {
  const data = Buffer.allocUnsafeSlow(bytes)
  let offset = 0
  while (offset < bytes) {
    const n = readSync(fd,data,offset,bytes-offset,start+offset)
    if (!n) throw Error('Unexpected end of prerender archive.')
    offset += n
  }
  return data
}

// All public page representations share one verified, immutable file.
// Read one slice at a time so the preload budget still bounds resident data.
function pageStore(entries, table, directory, budget, preload) {
  const { file, total } = entries[0]
  const path = join(directory,file)
  const id = fileIdentity(path,total)
  const fd = openSync(path,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const stat = fstatSync(fd,{bigint:true})
    if (!stat.isFile() || id !== identity(stat)) throw Error('Prerender archive changed during startup.')
    for (const entry of entries) {
      const slot = { ...entry, file:path, identity:id,
        ...(entry.gzip && { zipped:path, gzipIdentity:id }) }
      if (preload && entry.bytes <= preloadLimit && budget >= entry.bytes) {
        slot.raw = readSlice(fd,entry.offset,entry.bytes)
        budget -= entry.bytes
      }
      if (preload && entry.gzip && entry.gzip <= preloadLimit && budget >= entry.gzip) {
        slot.gz = readSlice(fd,entry.offset+entry.bytes,entry.gzip)
        budget -= entry.gzip
      }
      table.set(entry.path,slot)
    }
  } finally { closeSync(fd) }
}

export function staticStore(directory, entries, preload, production = preload) {
  let budget = 32 * 1024 * 1024
  const table = new Map()
  const pages = []
  for (const entry of entries) {
    if (entry.kind === 'prerender') {
      pages.push(entry)
      continue
    }
    const file = join(directory, entry.file)
    const bytes = entry.bytes + (entry.compressed ? entry.gzip : 0)
    const slot = { ...entry, file, zipped: entry.compressed ? join(directory, entry.compressed) : undefined }
    if (production) {
      slot.identity = fileIdentity(file, entry.bytes)
      if (slot.zipped) slot.gzipIdentity = fileIdentity(slot.zipped, entry.gzip)
    }
    if (preload && entry.bytes <= preloadLimit && budget >= bytes) {
      slot.raw = readFileSync(file)
      if (slot.zipped) slot.gz = readFileSync(slot.zipped)
      budget -= bytes
    }
    table.set(entry.path, slot)
  }
  if (pages.length) pageStore(pages,table,directory,budget,preload)
  return table
}

// Bind the public build digest to the pinned files. A replacement between
// restarts must not inherit a validator, even at the same size. Compute it
// only on first use so loading a large manifest stays cheap.
function publicTag(entry) {
  const tag = createHash('sha256').update(entry.digest).update(entry.identity)
  if (entry.zipped) tag.update(entry.gzipIdentity)
  return '"' + tag.digest('base64url') + '"'
}

// Only the private, pinned copy of a production build has stable file IDs.
// Derive the same validator as serveStatic and let the listener check those
// IDs against open descriptors before it uses the validator.
export function nativeFile(entry, raw, zipped) {
  const identity = fileIdentity(raw, entry.bytes)
  const gzipIdentity = zipped ? fileIdentity(zipped, entry.gzip) : '-'
  const tag = entry.kind === 'public' ? publicTag({ digest:entry.digest, identity, zipped, gzipIdentity }) : '-'
  return [tag, identity, gzipIdentity]
}

// If-None-Match permits weak tags. If-Match requires an exact strong
// validator. Commas inside a quoted tag do not separate list elements.
function matches(value, tag, weak) {
  if (value === '*' || value === tag || (weak && value === 'W/' + tag)) return true
  const item = /[ \t]*(?:(W\/)?("[\x21\x23-\x7e\x80-\xff]*")[ \t]*)?(?:,|$)/y
  let hit = false
  while (item.lastIndex < value.length) {
    const match = item.exec(value)
    if (!match) return false
    if (match[2] === tag && (weak || !match[1])) hit = true
  }
  return hit
}

// Match the listener's single-range policy. Return a half-open interval,
// null for an unsatisfiable range and undefined to send the full body.
// Bound decimal positions before arithmetic, even for very long fields.
function byteRange(value, size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value)
  if (!match || !size) return
  const [,first,last] = match
  if (!first) {
    if (!last) return
    const count = Math.min(Number(last),size)
    return count ? [size-count,size] : null
  }
  const start = Math.min(Number(first),size)
  const through = last ? Math.min(Number(last),size) : size
  if (through < start) return
  if (start === size) return null
  return [start,through === size ? size : through+1]
}

// Start small, then share 3 MiB of extra read space across active transfers
// in 16 KiB increments. Recompute on each pull so a late arrival can catch
// up. A stalled client holds only its current chunk until drain or close.
const readBlock = 16 * 1024
const normalRead = 64 * 1024
const maxExtra = 256 * 1024 - normalRead
const extraBudget = 3 * 1024 * 1024
let available = extraBudget, readers = 0

async function* largeFile(handle, bytes, start) {
  readers++
  try {
    let remaining = bytes
    while (remaining) {
      const share = Math.floor(extraBudget / readers / readBlock) * readBlock
      const target = remaining === bytes ? readBlock : normalRead + Math.min(maxExtra, available, share)
      const size = Math.min(remaining, target)
      const extra = Math.max(0, size - normalRead)
      available -= extra
      try {
        const chunk = Buffer.allocUnsafe(size)
        const { bytesRead } = await handle.read(chunk, 0, size, start + (bytes-remaining))
        if (!bytesRead) throw new Error('Unexpected end of static file.')
        remaining -= bytesRead
        yield bytesRead === size ? chunk : chunk.subarray(0, bytesRead)
      } finally { available += extra }
    }
  } finally { readers-- }
}

export async function serveStatic(req, res, entry) {
  const gzip = entry.zipped && acceptsGzip(req.headers['accept-encoding'])
  let bytes = gzip ? entry.gzip : entry.bytes
  const body = gzip ? entry.gz : entry.raw
  const page = entry.kind === 'prerender'
  let start = page ? entry.offset + (gzip ? entry.bytes : 0) : 0
  // Check the opened descriptor before sending headers. Preloaded bytes are
  // already tied to this build. Never reopen a verified pathname for streaming.
  let handle
  if (!body) {
    try {
      const file = gzip ? entry.zipped : entry.file
      const expected = gzip ? entry.gzipIdentity : entry.identity
      handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
      const stat = await handle.stat({ bigint:true })
      if (!stat.isFile() || Number(stat.size) !== (page ? entry.total : bytes) || (expected && identity(stat) !== expected))
        throw new Error('Static file changed.')
    } catch {
      await handle?.close()
      return res.writeHead(404, { 'Cache-Control':'no-store' }).end()
    }
  }
  try {
    // Evaluate only after checking the descriptor. Files with a gzip
    // sibling keep their shared weak validator and always use whole bodies.
    if (entry.kind === 'prerender') {
      res.setHeader('X-Bless-Cache', 'prerender')
      res.setHeader('Vary', 'Accept, Accept-Encoding, Cookie, Authorization, X-Vessel-Build, Sec-Fetch-Dest')
    } else if (entry.zipped) res.setHeader('Vary', 'Accept-Encoding')
    res.setHeader('Cache-Control', entry.cache)
    if (entry.kind === 'public' && entry.digest && entry.identity) {
      const tag = entry.validator ??= publicTag(entry)
      const strong = !entry.zipped
      res.setHeader('ETag', strong ? tag : 'W/' + tag)
      if (strong) res.setHeader('Accept-Ranges', 'bytes')
      const required = req.headers?.['if-match']
      if (required !== undefined && required !== '*' && (!strong || !matches(required,tag,false)))
        return res.writeHead(412, { 'Cache-Control': 'no-store' }).end()
      const condition = req.headers?.['if-none-match']
      if (condition !== undefined && matches(condition,tag,true)) return res.writeHead(304).end()
      if (strong && req.method === 'GET' && req.headers?.range !== undefined &&
          (req.headers['if-range'] === undefined || req.headers['if-range'] === tag)) {
        const range = byteRange(req.headers.range,bytes)
        if (range === null) {
          res.setHeader('Content-Range','bytes */'+bytes)
          res.setHeader('Content-Length',0)
          return res.writeHead(416, {'Cache-Control':'no-store'}).end()
        }
        if (range) {
          const [first,end] = range
          res.statusCode = 206
          res.setHeader('Content-Range','bytes '+first+'-'+(end-1)+'/'+bytes)
          start = first
          bytes = end-first
        }
      }
    }
    res.setHeader('Content-Type', entry.type)
    if (gzip) res.setHeader('Content-Encoding', 'gzip')
    res.setHeader('Content-Length', bytes)
    if (req.method === 'HEAD' || !bytes) return res.end()
    if (body) return res.end(bytes === body.length ? body : body.subarray(start,start+bytes))
    const stream = bytes > preloadLimit ? largeFile(handle, bytes, start) : handle.createReadStream({ start, end:start + bytes - 1 })
    await pipeline(stream, res)
  } finally {
    await handle?.close()
  }
}
