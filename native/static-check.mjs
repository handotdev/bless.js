// No HTTP renderer runs in this test. A successful asset response proves
// that the native path served bytes directly rather than forwarding a URL.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rename, rm, stat, symlink, writeFile } from 'node:fs/promises'
import { get } from 'node:http'
import { createHash } from 'node:crypto'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const bin = process.argv[2] || fileURLToPath(new URL('./bin/bless-' + process.platform + '-' + process.arch, import.meta.url))
const dir = await mkdtemp('/tmp/bless-static-')
const manifest = dir + '/asset files.tsv'
const body = Buffer.from('const greeting = "Blue Hour";\n'.repeat(100))
const zipped = gzipSync(body)
const asset = dir + '/blue hour.js'
const cache = 'public, max-age=31536000, immutable'
const mime = 'text/javascript; charset=utf-8'
const movie = Buffer.alloc(4 * 1024 * 1024 + 41)
for (let i = 0; i < movie.length - 4; i += 4) movie.writeUInt32LE(i, i)
const large = movie.subarray(1,2 * 1024 * 1024 + 1)
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const args = [dir + '/unused.sock', manifest]
const tag = '"' + 'a'.repeat(43) + '"'
async function identity(path) {
  const s = await stat(path, { bigint:true })
  return [s.dev, s.ino, s.mtimeNs, s.size].join('/')
}
let child
let exit
try {
  await writeFile(asset, body)
  await writeFile(asset + '.gz', zipped)
  await writeFile(asset + '.big', large)
  await writeFile(asset + '.big.gz', gzipSync(large))
  const disk = asset + '.movie'
  await writeFile(disk, movie)
  await writeFile(disk + '.gz', gzipSync(movie))
  // Force a non-zero, unaligned disk slice between two resident responses.
  const archive = dir + '/pages.bin'
  const tail = Buffer.from('{"article":"last"}')
  const packed = gzipSync(movie)
  await writeFile(archive,Buffer.concat([body,zipped,movie,packed,body,tail]))
  const routes = [
    ['__assets', 'asset', '/_bless/app.js', asset, mime, cache, asset + '.gz'],
    ['__public', 'public', '/record case.txt', asset, 'text/plain', 'public, max-age=0, must-revalidate'],
    ['__public', 'public', '/tag.txt', asset, 'text/plain', 'public, max-age=0, must-revalidate',
      asset + '.gz', tag, await identity(asset), await identity(asset + '.gz')],
    ['__public', 'public', '/large.bin', asset + '.big', 'application/octet-stream', 'public, max-age=0, must-revalidate', asset + '.big.gz'],
    ['__public', 'public', '/disk.bin', disk, 'application/octet-stream', 'public, max-age=0, must-revalidate',
      disk + '.gz', tag, await identity(disk), await identity(disk + '.gz')],
    ['__public', 'public', '/piece.mp4', asset + '.big', 'video/mp4', 'public, max-age=0, must-revalidate',
      '', tag, await identity(asset + '.big'), '-'],
    ['__public', 'public', '/film.mp4', disk, 'video/mp4', 'public, max-age=0, must-revalidate',
      '', tag, await identity(disk), '-'],
    ['r2', 'page', '/records/[slug]'],
    ['__pages','section','/prerender'],
    ['__pack','archive',archive,await identity(archive),'abcd1234abcd1234'],
    ['/records/a','/records/a','html',body.length,zipped.length],
    ['/records/a','/records/a','json',movie.length,packed.length],
    ['/records/b','/records/b','html',body.length,0],
    ['/records/b','/records/b','json',tail.length,0],
  ]
  const encode = rows => rows.map(row => row.join('\t')).join('\n') + '\n'
  await writeFile(manifest, encode(routes))
  child = spawn(bin, ['0', ...args], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, BLESS_PARENT: String(process.pid) } })
  exit = once(child, 'exit')
  const [line] = await Promise.race([
    once(createInterface({ input: child.stdout }), 'line'),
    exit.then(([status]) => { throw Error('Native listener failed (' + status + ')') }),
  ])
  assert.match(line, /^READY \d+$/)
  const port = line.split(' ')[1]
  const origin = 'http://127.0.0.1:' + port
  function request(path, encoding = 'identity', method = 'GET', headers = {}) {
    return fetch(origin + path, { signal: AbortSignal.timeout(3000), headers: { 'accept-encoding': encoding, ...headers }, method })
  }
  for (const coding of ['identity', 'gzip', 'gzip;q=0', 'deflate, GZip; q=1']) {
    const response = await request('/_bless/app.js', coding)
    assert.equal(response.status, 200)
    const compressed = coding === 'gzip' || coding.includes('GZip')
    assert.equal(response.headers.get('x-bless-engine'), 'blood')
    assert.equal(response.headers.get('content-type'), mime)
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff')
    assert.equal(response.headers.get('cache-control'), cache)
    assert.equal(response.headers.get('content-encoding'), compressed ? 'gzip' : null)
    assert.equal(response.headers.get('vary'), 'Accept-Encoding')
    assert.equal(response.headers.get('content-length'), String(compressed ? zipped.length : body.length))
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), body)
  }
  const head = await request('/_bless/app.js', 'gzip', 'HEAD')
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('content-length'), String(zipped.length))
  assert.equal((await head.arrayBuffer()).byteLength, 0)
  assert.equal((await request('/_bless/absent.js')).status, 404)
  assert.equal((await request('/records/blue-hour')).status, 502)
  const publicFile = await request('/record%20case.txt?q=1')
  assert.equal(publicFile.status, 200)
  assert.deepEqual(Buffer.from(await publicFile.arrayBuffer()), body)
  assert.equal(publicFile.headers.get('etag'), null)
  for (const method of ['GET','HEAD']) {
    for (const coding of ['identity','gzip']) {
      for (const value of ['*', tag, 'W/' + tag, '"a,b", W/' + tag + ', "other"']) {
        const cached = await request('/tag.txt', coding, method, { 'If-None-Match': value })
        assert.equal(cached.status, 304)
        assert.equal(cached.headers.get('etag'), 'W/' + tag)
        assert.equal(cached.headers.get('vary'), 'Accept-Encoding')
        assert.equal(cached.headers.get('cache-control'), 'public, max-age=0, must-revalidate')
        for (const field of ['content-type','content-encoding','content-length']) assert.equal(cached.headers.get(field), null)
        assert.equal((await cached.arrayBuffer()).byteLength, 0)
      }
    }
  }
  for (const value of ['"other"', tag + ',*', 'broken,' + tag, 'w/' + tag]) {
    const fresh = await request('/tag.txt', 'gzip', 'GET', { 'If-None-Match': value })
    assert.equal(fresh.status, 200)
    assert.equal(fresh.headers.get('etag'), 'W/' + tag)
    assert.equal(fresh.headers.get('content-encoding'), 'gzip')
    assert.deepEqual(Buffer.from(await fresh.arrayBuffer()), body)
  }
  const failed = await request('/tag.txt', 'identity', 'GET', { 'If-Match': tag, 'If-None-Match': '*' })
  assert.equal(failed.status, 412)
  assert.equal(failed.headers.get('cache-control'), 'no-store')
  assert.equal((await failed.arrayBuffer()).byteLength, 0)
  assert.equal((await request('/tag.txt', 'identity', 'GET', { 'If-Match':'*', 'If-None-Match':'*' })).status, 304)
  // Check a non-aligned offset on both sides of the preload threshold.
  // One slice crosses many sendfile / send_vectored2 polling turns.
  for (const [url,bytes] of [['/piece.mp4',large],['/film.mp4',movie]]) {
    const length = bytes.length
    const part = (range,extra={}) => request(url,'gzip','GET',{range,...extra})
    for (const [range,first,end] of [
      ['bytes=0-0',0,1], ['bytes=1001-1700003',1001,1700004],
      ['bytes=-13',length-13,length], ['BYTES='+(length-4)+'-',length-4,length],
      ['bytes=314159-'+'9'.repeat(100),314159,length]
    ]) {
      const response = await part(range,{'if-range':tag,'if-match':'W/"other", '+tag})
      assert.equal(response.status,206)
      assert.equal(response.headers.get('accept-ranges'),'bytes')
      assert.equal(response.headers.get('content-range'),'bytes '+first+'-'+(end-1)+'/'+length)
      assert.equal(response.headers.get('content-length'),String(end-first))
      assert.equal(response.headers.get('content-type'),'video/mp4')
      assert.equal(response.headers.get('content-encoding'),null)
      assert.equal(response.headers.get('etag'),tag)
      assert.equal(digest(Buffer.from(await response.arrayBuffer())),digest(bytes.subarray(first,end)))
    }
    const miss = await part('bytes='+length+'-')
    assert.equal(miss.status,416)
    assert.equal(miss.headers.get('content-range'),'bytes */'+length)
    assert.equal(miss.headers.get('cache-control'),'no-store')
    assert.equal((await miss.arrayBuffer()).byteLength,0)
    assert.equal((await part('bytes=-0',{'if-none-match':'W/'+tag})).status,304)
    assert.equal((await part('bytes=0-0',{'if-match':'W/'+tag})).status,412)
    const full = await part('bytes=0-0',{'if-range':'W/'+tag})
    assert.equal(full.status,200)
    assert.equal(full.headers.get('content-range'),null)
    assert.equal(digest(Buffer.from(await full.arrayBuffer())),digest(bytes))
    const metadata = await request(url,'identity','HEAD',{range:'bytes=0-1'})
    assert.equal(metadata.status,200)
    assert.equal(metadata.headers.get('content-length'),String(length))
  }
  const whole = await request('/tag.txt','gzip','GET',{range:'bytes=0-0'})
  assert.equal(whole.status,200)
  assert.equal(whole.headers.get('accept-ranges'),null)
  assert.deepEqual(Buffer.from(await whole.arrayBuffer()),body)
  const checkResident = async coding => {
    const file = await request('/large.bin', coding)
    assert.equal(file.status, 200)
    assert.equal(file.headers.get('content-encoding'), coding === 'gzip' ? coding : null)
    assert.equal(digest(Buffer.from(await file.arrayBuffer())), digest(large))
  }
  await checkResident('identity')
  await checkResident('gzip')
  const checkMovie = async coding => {
    const file = await request('/disk.bin', coding)
    assert.equal(file.status, 200)
    assert.equal(file.headers.get('content-encoding'), coding === 'gzip' ? coding : null)
    assert.equal(digest(Buffer.from(await file.arrayBuffer())), digest(movie))
  }
  await checkMovie('identity')
  await checkMovie('gzip')
  const nav = {accept:'application/vnd.vessel+json'}
  for (const encoding of ['identity','gzip']) for (const method of ['GET','HEAD']) {
    const file = await request('/records/a',encoding,method,nav)
    assert.equal(file.status,200)
    assert.equal(file.headers.get('x-bless-cache'),'prerender')
    assert.equal(file.headers.get('content-type'),'application/json; charset=utf-8')
    assert.equal(file.headers.get('content-length'),String(encoding==='gzip'?packed.length:movie.length))
    const data = Buffer.from(await file.arrayBuffer())
    if (method==='HEAD') assert.equal(data.length,0)
    else assert.equal(digest(data),digest(movie))
  }
  assert.deepEqual(Buffer.from(await (await request('/records/a','gzip')).arrayBuffer()),body)
  assert.deepEqual(Buffer.from(await (await request('/records/b','identity','GET',nav)).arrayBuffer()),tail)
  const proxy = {...nav,forwarded:'for=192.0.2.7;proto=https','x-real-ip':'192.0.2.7',
    'x-forwarded-for':'192.0.2.7','x-forwarded-host':'ignored.example','x-forwarded-port':'443','x-forwarded-proto':'https'}
  assert.deepEqual(Buffer.from(await (await request('/records/b','identity','GET',proxy)).arrayBuffer()),tail)
  // There is no renderer in this test. A 502 proves that the public copy
  // cannot escape through a forwarding field mixed with private headers.
  for (const key of ['cookie','authorization','proxy-authorization','x-forwarded-client-cert','x-forwarded-user']) {
    const res = await request('/records/b','identity','GET',{...proxy,[key]:'private'})
    assert.equal(res.status,502,key)
    assert.equal(res.headers.has('x-bless-cache'),false)
    await res.arrayBuffer()
  }
  const diskHead = await request('/disk.bin', 'identity', 'HEAD')
  assert.equal(diskHead.headers.get('content-length'), String(movie.length))
  assert.equal((await diskHead.arrayBuffer()).byteLength, 0)
  const validate = () => request('/disk.bin', 'identity', 'GET', { 'If-None-Match': tag })
  assert.equal((await validate()).status, 304)
  const pause = (path = '/disk.bin',headers={}) => new Promise((resolve, reject) => {
    get(origin + path, { agent:false,headers, signal:AbortSignal.timeout(10000) }, res => {
      res.pause()
      resolve(res)
    }).on('error', reject)
  })
  const readers = await Promise.all(Array.from({length:8},()=>pause('/large.bin')))
  for (const reader of readers.slice(0,4)) reader.destroy()
  await checkResident('gzip')
  await Promise.all(readers.slice(4).map(async reader=>{
    const hash = createHash('sha256')
    for await (const chunk of reader) hash.update(chunk)
    assert.equal(hash.digest('hex'),digest(large))
  }))
  const slow = await pause()
  assert.equal(slow.statusCode, 200)
  const partial = await pause('/film.mp4',{range:'bytes=9876-'})
  assert.equal(partial.statusCode,206)
  for (let i=0;i<4;i++) (await pause('/film.mp4',{range:'bytes=1-'})).destroy()
  for (let i = 0; i < 8; i++) (await pause()).destroy()
  assert.equal((await request('/tag.txt', 'identity', 'HEAD')).status, 200)
  // A checked transfer keeps reading the original file. Reopen attempts
  // must reject a replacement, including on a conditional request.
  await rename(disk, disk + '.saved')
  await writeFile(disk, Buffer.alloc(movie.length, 23))
  const missing = await validate()
  assert.equal(missing.status, 404)
  const changed = await request('/film.mp4','identity','GET',{range:'bytes=0-0','if-range':tag})
  assert.equal(changed.status,404)
  assert.equal(changed.headers.get('content-range'),null)
  await changed.arrayBuffer()
  const sum = createHash('sha256')
  for await (const chunk of partial) sum.update(chunk)
  assert.equal(sum.digest('hex'),digest(movie.subarray(9876)))
  assert.equal(missing.headers.get('etag'), null)
  await missing.arrayBuffer()
  await rename(disk, disk + '.other')
  await symlink(disk + '.other', disk)
  const replaced = await request('/disk.bin')
  assert.equal(replaced.status, 404)
  await replaced.arrayBuffer()
  const hash = createHash('sha256')
  for await (const chunk of slow) hash.update(chunk)
  assert.equal(hash.digest('hex'),digest(movie))
  await rename(disk + '.saved', disk)
  await checkMovie('identity')
  const busy = spawn(bin, [port, ...args], { stdio: ['ignore', 'pipe', 'pipe'] })
  const diagnostics = []
  busy.stderr.on('data', bytes => diagnostics.push(bytes))
  const [status] = await once(busy, 'exit')
  assert.equal(status, 1)
  assert.match(Buffer.concat(diagnostics).toString(), /Check the port/)
  const missingParent = spawn(bin, ['0', ...args], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, BLESS_PARENT: '2147483647' } })
  const deadline = setTimeout(() => missingParent.kill('SIGKILL'), 3000)
  const [orphanStatus] = await once(missingParent, 'exit')
  clearTimeout(deadline)
  assert.equal(orphanStatus, 0)
  // The listener must reject malformed tables before announcing readiness.
  for (const change of [
    rows=>rows.pop(),
    rows=>rows.at(-1)[1]='/records/a',
    rows=>rows.at(-1)[3]--,
    rows=>rows.at(-1)[3]='18446744073709551615',
    rows=>rows.at(-1)[4]=1,
    rows=>rows.at(-2)[4]='bad',
    rows=>rows.at(-5)[3]='',
    rows=>{ for (const row of rows.slice(-2)) row[0]=row[1]='/records/a' }
  ]) {
    const copy = structuredClone(routes)
    change(copy)
    await writeFile(manifest,encode(copy))
    const invalid = spawn(bin,['0',...args],{stdio:'ignore',timeout:3000})
    assert.deepEqual(await once(invalid,'exit'),[1,null],String(change))
  }
  console.log(JSON.stringify({ engine: 'blood', directStatic: true, gzip: true, revalidation: true, ranges: true, streamedBytes: movie.length,
    renderer: 'absent', busyPort: status, orphanExit: orphanStatus }))
} finally {
  if (child && child.exitCode == null && child.signalCode == null) {
    child.kill()
    const timer = setTimeout(() => child.kill('SIGKILL'), 4000)
    const [code, signal] = await exit
    clearTimeout(timer)
    assert.deepEqual([code, signal], [0, null])
  }
  await rm(dir, { recursive: true, force: true })
}
