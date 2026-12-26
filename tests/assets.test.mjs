import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync,mkdtempSync,readFileSync,renameSync,rmSync,symlinkSync,truncateSync,writeFileSync } from 'node:fs'
import { Writable } from 'node:stream'
import { inventory,staticStore,serveStatic } from '../packages/blessjs/src/assets.mjs'
import { writeNativeRoutes } from '../packages/blessjs/src/manifest.mjs'
import { digest } from './support.mjs'

function fixture(t) {
  mkdirSync('.work',{recursive:true})
  const root = mkdtempSync(join(process.cwd(),'.work/public-'))
  t.after(()=>rmSync(root,{recursive:true,force:true}))
  for (const dir of ['public','private']) {
    mkdirSync(join(root,dir))
    writeFileSync(join(root,dir,'file.txt'),dir==='public'?'Record':'Marker')
  }
  return root
}

test('a saved development asset cannot cross a replaced file or parent directory',async t=>{
  const root = fixture(t)
  const file = 'public/file.txt'
  const entry = staticStore(root,[inventory('/file.txt','public',file,root,true)],false).get('/file.txt')
  async function read(method='GET') {
    const chunks = []
    const res = new Writable({write(chunk,encoding,cb){ chunks.push(chunk); cb() }})
    res.statusCode=200
    res.writeHead=status=>{ res.statusCode=status;return res }
    res.setHeader=()=>{}
    await serveStatic({method},res,entry)
    return [res.statusCode,Buffer.concat(chunks).toString()]
  }
  assert.deepEqual(await read(),[200,'Record'])
  assert.deepEqual(await read('HEAD'),[200,''])
  renameSync(join(root,file),join(root,'backup'))
  symlinkSync('../private/file.txt',join(root,file))
  assert.deepEqual(await read(),[404,''])
  renameSync(join(root,'public'),join(root,'old'))
  symlinkSync('private',join(root,'public'))
  assert.deepEqual(await read(),[404,''])
})

test('production public digests include the exact stored bytes of compressed text and binary files', t=>{
  const root = fixture(t)
  for (const ext of ['txt','bin']) {
    const file = 'public/file.'+ext
    writeFileSync(join(root,file),Buffer.alloc(65538,97))
    const meta = inventory('/file.'+ext,'public',file,root,false)
    assert.equal(meta.digest,digest(join(root,file)))
    assert.equal(!!meta.compressed,ext==='txt')
  }
})

test('a streamed production asset keeps the identity and size from its pinned build', async t => {
  const root = fixture(t)
  const file = 'public/file.txt'
  const meta = inventory('/file.txt', 'public', file, root, false)
  const entry = staticStore(root, [meta], false, true).get(meta.path)
  assert.throws(() => staticStore(root, [{ ...meta, bytes:meta.bytes + 1 }], true), /differs/)
  renameSync(join(root,file), join(root,'backup'))
  writeFileSync(join(root,file),'Change')
  const res = new Writable({write() { assert.fail('Unexpected file bytes') }})
  res.writeHead = status => { res.statusCode = status; return res }
  await serveStatic({method:'GET'},res,entry)
  assert.equal(res.statusCode,404)
})

async function readAsset(entry, headers = {}, method = 'GET') {
  const chunks = [], fields = new Headers()
  const res = new Writable({ write(chunk, encoding, done) { chunks.push(chunk); done() } })
  res.statusCode = 200
  res.setHeader = (key,value) => fields.set(key,value)
  res.writeHead = (status,extra) => {
    res.statusCode = status
    for (const [key,value] of Object.entries(extra ?? {})) fields.set(key,value)
    return res
  }
  await serveStatic({method,headers},res,entry)
  return { status:res.statusCode, fields, body:Buffer.concat(chunks) }
}

test('large files share spare read space and return it on cancellation, completion and error', async t => {
  const root = fixture(t), file = 'public/library.bin'
  const bytes = Buffer.alloc(2 * 1024 * 1024 + 37)
  for (let i = 0; i < bytes.length; i++) bytes[i] = i % 251
  writeFileSync(join(root, file), bytes)
  const meta = inventory('/library.bin', 'public', file, root, false)
  const entry = staticStore(root, [meta], true).get(meta.path)
  assert.equal(entry.raw, undefined)
  const held = []
  async function hold() {
    let ready, release, offset = 0
    const wait = () => new Promise(resolve => { ready = resolve })
    const started = wait()
    const res = new Writable({
      highWaterMark: 1,
      write(chunk, encoding, done) {
        assert.deepEqual(chunk,bytes.subarray(offset,offset + chunk.length))
        offset += chunk.length
        if (!ready) return done()
        release = done
        ready(chunk.length)
        ready = undefined
      }
    })
    res.setHeader = () => {}
    const finished = serveStatic({ method: 'GET', headers: {} }, res, entry)
    const blocked = step => Promise.race([step, finished.then(() => assert.fail('Expected a held write'))])
    const download = {
      res, finished,
      next() {
        const step = wait()
        release()
        return blocked(step)
      },
      resume() { release(); return finished }
    }
    held.push(download)
    assert.equal(await blocked(started), 16 * 1024)
    return download
  }
  try {
    // Early readers can borrow the entire budget. Newcomers still make
    // progress and get an equal share at the next round of reads.
    for (let i = 0; i < 32; i++) {
      const download = await hold()
      assert.equal(await download.next(), (i < 16 ? 256 : 64) * 1024)
    }
    for (const download of held) assert.equal(await download.next(), 160 * 1024)
    for (const download of held.slice(0, 15)) {
      download.res.destroy(new Error('cancelled'))
      await assert.rejects(download.finished, /cancelled/)
    }
    await held[15].resume()
    for (const download of held.slice(16)) assert.equal(await download.next(), 256 * 1024)
  } finally {
    for (const { res } of held) res.destroy()
    await Promise.allSettled(held.map(item => item.finished))
  }
  const full = await readAsset(entry)
  assert.deepEqual(full.body, bytes)
  const tag = full.fields.get('etag')
  assert.ok(tag)
  assert.equal((await readAsset(entry, { 'if-none-match': tag })).status, 304)
  const rest = await readAsset(entry, { range:'bytes=31-', 'if-range':tag })
  assert.equal(rest.status,206)
  assert.ok(rest.body.equals(bytes.subarray(31)))
  const interrupted = await hold()
  assert.equal(await interrupted.next(), 256 * 1024)
  truncateSync(join(root,file))
  await assert.rejects(interrupted.resume(), /Unexpected end/)
})

test('public revalidation handles lists, weak comparison, coding and strong preconditions', async t => {
  const root = fixture(t), file = 'public/file.txt'
  const bytes = Buffer.alloc(4096,97)
  writeFileSync(join(root,file),bytes)
  const meta = inventory('/file.txt','public',file,root,false)
  for (const preload of [true,false]) {
    const entry = staticStore(root,[meta],preload,true).get(meta.path)
    const first = await readAsset(entry)
    assert.deepEqual(first.body,bytes)
    const tag = first.fields.get('etag')
    assert.match(tag,/^W\/"[A-Za-z0-9_-]+"$/)
    const strong = tag.slice(2)
    for (const coding of ['identity','gzip']) {
      const whole = await readAsset(entry,{range:'bytes=1-2','accept-encoding':coding})
      assert.equal(whole.status,200)
      assert.equal(whole.fields.get('accept-ranges'),null)
      assert.equal(whole.fields.get('content-range'),null)
      assert.deepEqual(whole.body,coding==='gzip'?readFileSync(join(root,meta.compressed)):bytes)
    }
    for (const condition of [tag, strong, '*', '"a,b", \t'+tag+', "c"', ',,'+strong+',']) {
      for (const method of ['GET','HEAD']) {
        const response = await readAsset(entry,{'if-none-match':condition,'accept-encoding':'gzip'},method)
        assert.equal(response.status,304)
        assert.equal(response.body.length,0)
        assert.equal(response.fields.get('etag'),tag)
        assert.equal(response.fields.get('cache-control'),meta.cache)
        assert.equal(response.fields.get('vary'),'Accept-Encoding')
        for (const field of ['content-length','content-encoding','content-type']) assert.ok(!response.fields.has(field))
      }
    }
    for (const condition of ['"other"', 'bad,'+tag, '"prefix,'+tag, tag+' trailing', tag+',*', 'w/'+strong]) {
      const response = await readAsset(entry,{'if-none-match':condition})
      assert.equal(response.status,200)
      assert.deepEqual(response.body,bytes)
    }
    const failed = await readAsset(entry,{'if-match':strong,'if-none-match':tag})
    assert.equal(failed.status,412)
    assert.equal(failed.fields.get('cache-control'),'no-store')
    assert.equal((await readAsset(entry,{'if-match':'*','if-none-match':tag})).status,304)
  }
})

test('a pinned single representation supports resumable reads with strong validators',async t=>{
  const root = fixture(t), file = 'public/movie.mp4'
  const bytes = Buffer.alloc(100003)
  for (let i=0;i<bytes.length;i++) bytes[i]=i%251
  writeFileSync(join(root,file),bytes)
  const meta = inventory('/movie.mp4','public',file,root,false)
  const huge = '9'.repeat(1000)
  for (const preload of [true,false]) {
    const entry = staticStore(root,[meta],preload,true).get(meta.path)
    const get = (range,headers={},method) => readAsset(entry,{range,...headers},method)
    const head = await get('bytes=1-2',{},'HEAD')
    assert.equal(head.status,200)
    assert.equal(head.body.length,0)
    assert.equal(head.fields.get('content-range'),null)
    assert.equal(head.fields.get('content-length'),String(bytes.length))
    assert.equal(head.fields.get('accept-ranges'),'bytes')
    const tag = head.fields.get('etag')
    assert.match(tag,/^"[A-Za-z0-9_-]+"$/)
    for (const [range,first,end] of [
      ['bytes=0-0',0,1],['BYTES=0001-00012',1,13],['bytes=-7',99996,100003],
      ['bytes=17-',17,100003],['bytes=65535-65537',65535,65538],['bytes=100002-100003',100002,100003],
      ['bytes=12-'+huge,12,100003],['bytes=-'+huge,0,100003]
    ]) {
      const part = await get(range,{'if-match':'"a,b", W/"wrong", '+tag,'if-range':tag})
      assert.equal(part.status,206,range)
      assert.equal(part.fields.get('etag'),tag)
      assert.equal(part.fields.get('accept-ranges'),'bytes')
      assert.equal(part.fields.get('content-type'),'video/mp4')
      assert.equal(part.fields.get('content-length'),String(end-first))
      assert.equal(part.fields.get('content-range'),'bytes '+first+'-'+(end-1)+'/'+bytes.length)
      assert.ok(part.body.equals(bytes.subarray(first,end)))
    }
    for (const range of ['bytes=-0','bytes=100003-','bytes='+huge+'-']) {
      const outside = await get(range)
      assert.equal(outside.status,416,range)
      assert.equal(outside.body.length,0)
      assert.equal(outside.fields.get('cache-control'),'no-store')
      assert.equal(outside.fields.get('content-range'),'bytes */100003')
    }
    for (const range of ['units=1-10','bytes=-','bytes=4-3','bytes=1-2,4-6','bytes=1-2x','bytes=0-'+huge+'x']) {
      const whole = await get(range)
      assert.equal(whole.status,200,range)
      assert.equal(whole.fields.get('content-range'),null)
      assert.ok(whole.body.equals(bytes))
    }
    for (const guard of ['"old"','W/'+tag,tag+', '+tag,'*','','Wed, 21 Oct 2015 07:28:00 GMT']) {
      const stale = await get('bytes=-0',{'if-range':guard})
      assert.equal(stale.status,200,guard)
      assert.ok(stale.body.equals(bytes))
    }
    for (const guard of ['W/'+tag,'"old"',tag+' trailing',tag+',*']) {
      assert.equal((await get('bytes=1-',{'if-match':guard,'if-none-match':'*'})).status,412)
    }
    assert.equal((await get('bytes=-0',{'if-match':tag,'if-none-match':'W/'+tag})).status,304)
    assert.equal((await get('bytes=0-0',{'if-match':'*','if-none-match':'"old"'})).status,206)
  }
  writeFileSync(join(root,file),'')
  const empty = inventory('/movie.mp4','public',file,root,false)
  for (const preload of [true,false]) {
    const response = await readAsset(staticStore(root,[empty],preload,true).get(empty.path),{range:'bytes=0-0'})
    assert.equal(response.status,200)
    assert.equal(response.body.length,0)
    assert.equal(response.fields.get('content-range'),null)
  }
})

test('public files use the same validators through both production listeners', async t => {
  const root = fixture(t), file = 'public/file.txt'
  for (const size of [9,4096,4 * 1024 * 1024]) {
    writeFileSync(join(root,file),Buffer.alloc(size,97))
    const asset = inventory('/file.txt','public',file,root,false)
    const table = async () => {
      writeNativeRoutes(join(root,'routes.tsv'),root,{ routes:[],assets:[asset] })
      const fields = readFileSync(join(root,'routes.tsv'),'utf8').trimEnd().split('\t')
      const entry = staticStore(root,[asset],true,true).get(asset.path)
      assert.deepEqual(fields.slice(8),[entry.identity,entry.gzipIdentity ?? '-'])
      assert.equal((asset.compressed?'W/':'')+fields[7],(await readAsset(entry)).fields.get('etag'))
      return fields[7]
    }
    const first = await table()
    renameSync(join(root,file), join(root,'replaced-'+size))
    writeFileSync(join(root,file),Buffer.alloc(size,98))
    assert.notEqual(await table(),first)
  }
})

test('a validator cannot bypass a changed file or cross into development or versioned assets', async t => {
  const root = fixture(t), file = 'public/file.txt'
  const meta = inventory('/file.txt','public',file,root,false)
  const entry = staticStore(root,[meta],false,true).get(meta.path)
  const tag = (await readAsset(entry)).fields.get('etag')
  const headers = {'if-none-match':tag,'if-range':tag,range:'bytes=1-2'}
  renameSync(join(root,file),join(root,'previous'))
  writeFileSync(join(root,file),'Change')
  const missing = await readAsset(entry,headers)
  assert.equal(missing.status,404)
  assert.equal(missing.fields.get('etag'),null)
  const again = await readAsset(staticStore(root,[meta],false,true).get(meta.path),headers)
  assert.equal(again.status,200)
  assert.notEqual(again.fields.get('etag'),tag)
  assert.equal(again.body.toString(),'Change')
  for (const kind of ['public','asset']) {
    const dev = kind === 'public'
    const asset = inventory(meta.path,kind,file,root,dev)
    const other = await readAsset(staticStore(root,[asset],!dev).get(meta.path),{'if-none-match':'*',range:'bytes=1-2'})
    assert.equal(other.status,200)
    assert.equal(other.fields.get('accept-ranges'),null)
    assert.equal(other.fields.get('etag'),null)
    assert.equal(other.body.toString(),'Change')
  }
})
