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
