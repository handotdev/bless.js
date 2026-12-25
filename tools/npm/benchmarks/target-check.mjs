// Copied beside the cross-built executable. No npm install or source checkout
// is required. Node is the test driver. The executable receives no Node PATH.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const file = join(import.meta.dirname,'listening-room')
const meta = JSON.parse(readFileSync(join(import.meta.dirname,'expected.json')))
assert.equal(process.platform + '-' + process.arch,meta.target)
assert.equal(createHash('sha256').update(readFileSync(file)).digest('hex'),meta.sha256)
const env = { LANG:'C.UTF-8', PATH:'/absent' }
const info = JSON.parse(execFileSync(file,['--inspect'],{env,timeout:20000}))
assert.equal(info.target,meta.target)
assert.equal(info.version,meta.version)
assert.equal(info.name,'listening-room')
const child = spawn(file,['--port','0','--workers','8'],{env,cwd:tmpdir(),stdio:['ignore','pipe','inherit']})
const closed = once(child,'exit')
try {
  const [line] = await once(child.stdout,'data',{signal:AbortSignal.timeout(15000)})
  const port = line.toString().match(/^READY (\d+)\n/)[1]
  const ids = new Set(), serials = new Set()
  const get = async path=>{
    const r = await fetch('http://127.0.0.1:'+port+path,{signal:AbortSignal.timeout(15000)})
    assert.equal(r.status,200)
    assert.equal(r.headers.get('x-bless-engine'),'standalone')
    const id = r.headers.get('x-vessel-request-id')
    assert.match(id,/^\d+$/)
    assert(!ids.has(id))
    ids.add(id)
    return r.text()
  }
  const plain = await get('/plain')
  assert.match(plain,/<h1>Hello<\/h1>/)
  assert.doesNotMatch(plain,/<script|modulepreload/)
  const css = plain.match(/<link rel="stylesheet"[^>]*href="([^"]+)"/)[1]
  assert.match(await get(css),/font-family|background/)
  await Promise.all(Array.from({length:64},async(_,i)=>{
    const slug = 'check-'+i
    const html = await get('/records/'+slug)
    assert(html.includes('data-record="'+slug+'"'))
    assert.match(html,/<script id="__bless"/)
    const serial = html.match(/data-serial="([a-f0-9-]{36})"/)[1]
    assert(!serials.has(serial))
    serials.add(serial)
  }))
  assert.equal(JSON.parse(await get('/api/pulse')).tracks,12)
  console.log(JSON.stringify({ ...meta, responses:ids.size, unique:serials.size, htmlOnly:true }))
} finally {
  child.kill('SIGTERM')
  const timer = setTimeout(()=>child.kill('SIGKILL'),6000).unref()
  try { assert.deepEqual(await closed,[0,null]) } finally { clearTimeout(timer) }
}
