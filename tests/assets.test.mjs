import test from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'
import { mkdirSync,mkdtempSync,renameSync,rmSync,symlinkSync,writeFileSync } from 'node:fs'
import { Writable } from 'node:stream'
import { inventory,staticStore,serveStatic } from '../packages/blessjs/src/assets.mjs'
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

test('a validator cannot bypass a changed file or cross into development or versioned assets', async t => {
  const root = fixture(t), file = 'public/file.txt'
  const meta = inventory('/file.txt','public',file,root,false)
  const entry = staticStore(root,[meta],false,true).get(meta.path)
  const tag = (await readAsset(entry)).fields.get('etag')
  const headers = {'if-none-match':tag}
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
    const other = await readAsset(staticStore(root,[asset],!dev).get(meta.path),{'if-none-match':'*'})
    assert.equal(other.status,200)
    assert.equal(other.fields.get('etag'),null)
    assert.equal(other.body.toString(),'Change')
  }
})
