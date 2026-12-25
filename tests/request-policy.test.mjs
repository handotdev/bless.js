import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { requestBudget } from '../packages/blessjs/src/runtime.mjs'
import { requestOrigin, transportOnly, validAuthority } from '../packages/blessjs/src/origin.mjs'
import { readBuild } from '../packages/blessjs/src/manifest.mjs'

test('trusted deployments canonicalize the public origin and host together', () => {
  assert.equal(requestOrigin(undefined), undefined)
  assert.deepEqual(requestOrigin('https://Records.example:443/'), {
    origin:'https://records.example', host:'records.example'
  })
  assert.deepEqual(requestOrigin('https://[::1]:8443/'), {origin:'https://[::1]:8443', host:'[::1]:8443'})
  assert.throws(() => requestOrigin('records.example'), /public protocol and host/)
  assert.throws(() => requestOrigin('https://records.example:65536'), /hostname and port/)
  assert.throws(() => requestOrigin('https://user:private@records.example/path'), error => {
    assert.match(error.message, /Omit credentials, paths/)
    assert.doesNotMatch(error.message, /user:private/)
    return true
  })
})

test('the direct and embedded renderers agree on hostnames and proxy metadata', () => {
  for (const name of ['localhost:3000', 'shop.example', 'shop.example.', '[::1]:443', '127.0.0.1'])
    assert.ok(validAuthority(name), name)
  for (const name of ['', 'records.example:65536', 'one two', 'sample..example', 'x'.repeat(64)])
    assert.equal(validAuthority(name), false)
  for (const name of ['x-bless-route', 'forwarded', 'x-forwarded-host', 'x-forwarded-proto',
    'proxy-authorization', 'x-real-ip', 'x-vessel-request-id'])
    assert.ok(transportOnly(name), name)
  for (const name of ['cookie', 'authorization', 'accept', 'origin']) assert.ok(!transportOnly(name))
})

test('upload reservations are bounded per server and released on close', () => {
  const admit = requestBudget('node', 1024 * 1024)
  const incoming = (headers = {}, method = 'POST') => ({
    method, url: '/upload', headers:{host:'localhost', ...headers}, headersDistinct:{host:['localhost']}
  })
  const upload = new EventEmitter()
  const one = incoming({ 'content-length': '1' })
  assert.equal(admit(incoming({ 'transfer-encoding':'chunked' }), upload), 0)
  assert.equal(admit(one, new EventEmitter()), 503)
  assert.equal(admit(incoming({}, 'GET'), new EventEmitter()), 0)
  upload.emit('close')
  upload.emit('close')
  assert.equal(admit(one, new EventEmitter()), 0)
  assert.equal(admit(incoming({ 'content-length': '1048576' }), new EventEmitter()), 503)
  assert.equal(admit(incoming({ 'content-length': '1048577' }), new EventEmitter()), 413)
  assert.equal(admit(incoming({ 'content-length': '1' }, 'HEAD'), new EventEmitter()), 400)
  assert.equal(admit({ ...one, url: '/'+ 'a'.repeat(8192) }, new EventEmitter()), 414)
  assert.equal(admit({ ...one, headersDistinct: { host:['a','b'] } }, new EventEmitter()), 400)
})

test('production builds keep server modules and assets in their own directories', t => {
  const dir = mkdtempSync(join(tmpdir(),'vessel-manifest-'))
  t.after(() => rmSync(dir, {recursive:true, force:true}))
  function read(asset, server = 'server/home.mjs') {
    writeFileSync(join(dir,'manifest.json'), JSON.stringify({
      version:1, routes:[{server:[server]}], assets:[asset]
    }))
    return readBuild(dir)
  }
  const asset = {kind:'public', file:'public/cover.svg'}
  assert.equal(read(asset).version, 1)
  assert.throws(() => read({...asset, file:'server/home.mjs'}), /Invalid public/)
  assert.throws(() => read({...asset, compressed:'client/style.css'}), /Invalid compressed/)
  assert.throws(() => read(asset, 'client/home.mjs'), /Invalid server/)
})
