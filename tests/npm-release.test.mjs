import test from 'node:test'
import assert from 'node:assert/strict'
import { needsPublish, plan, requireRuntimes, runtimeInputs, waitForRegistry } from '../tools/npm/release.mjs'

const v = n => '0.2.0-alpha.' + n
const registry = (n, integrity) => ({ latest: v(n), versions: { [v(n)]: { dist: { integrity } } } })
const pack = version => ({ version, framework: { integrity: 'sdk' }, generator: { integrity: 'cli' } })

test('allocate above both registries and reserve the outstanding previews', () => {
  assert.equal(plan([registry(2), registry(3)], pack).version, v(5))
  assert.equal(plan([registry(9, 'old'), registry(10, 'old')], pack).version, v(11))
  assert.equal(plan([registry(8, 'sdk'), registry(8, 'old')], pack).version, v(9))
})

test('resume a matching partial release and never reuse different framework bytes', () => {
  const published = registry(7, 'sdk')
  const pending = registry(6, 'cli')
  const release = plan([published, pending], pack)
  assert.equal(release.version, v(7))
  assert.equal(needsPublish(published, release.framework, v(7)), false)
  assert.equal(needsPublish(pending, release.generator, v(7)), true)
  assert.equal(plan([registry(7, 'different'), pending], pack).version, v(8))
})

test('identical reruns do not publish and superseded tarballs cannot move latest back', () => {
  const sdk = registry(8, 'sdk')
  const cli = registry(8, 'cli')
  const release = plan([sdk, cli], pack)
  assert.equal(release.version, v(8))
  assert.equal(needsPublish(cli, release.generator, release.version), false)
  assert.throws(() => needsPublish(cli, release.generator, v(7)), /newer/)
  assert.throws(() => needsPublish(cli, release.framework, v(8)), /different bytes/)
  assert.throws(() => needsPublish(cli, release.generator, '0.2.0'), /release line/)
})

function nativeRelease() {
  const runtimes = {}
  for (const target of ['darwin-arm64','linux-arm64','linux-x64']) {
    const name = 'vessel-react-runtime-' + target
    runtimes[target] = {
      name, version:v(2), filename:name + '-' + v(2) + '.tgz',
      descriptor:'a'.repeat(64), integrity:'sha512-' + 'A'.repeat(86) + '=='
    }
  }
  return {version:v(6),runtimes}
}

test('require exact target versions and archive identities before publishing the SDK', async () => {
  const release = nativeRelease()
  const urls = []
  function response(url,changed = false) {
    urls.push(url)
    const [name, version] = url.split('/').slice(-2)
    const item = runtimeInputs(release).find(r=>r.name===name)
    return {ok:true, json:async()=>({
      name, version, dist:{
        integrity:changed?'invalid':item.integrity,
        tarball:'https://registry.npmjs.org/' + name + '/-/' + item.filename
      }
    })}
  }
  await requireRuntimes(release,url=>response(url))
  assert.equal(new Set(urls).size,3)
  assert(urls.every(url=>url.endsWith('/'+v(2))))
  await assert.rejects(requireRuntimes(release,()=>({ok:false,status:404})),/Release the verified runtime/)
  await assert.rejects(requireRuntimes(release,url=>response(url,true)),/different bytes/)
  const bad = nativeRelease()
  bad.runtimes['linux-x64'].filename = '../../invalid.tgz'
  assert.throws(()=>runtimeInputs(bad))
  delete bad.runtimes['linux-x64']
  assert.throws(()=>runtimeInputs(bad),/Incomplete runtime inventory/)
})

test('wait for npm processing and fail closed on conflicting package contents', async () => {
  const release = pack(v(5))
  let reads = 0
  const slow = () => ++reads < 41 ? registry(2, 'old') : registry(5, 'sdk')
  const sleep = () => {}
  await waitForRegistry(release.framework, v(5), slow, sleep)
  assert.equal(reads, 41)
  await assert.rejects(waitForRegistry(release.framework, v(5), () => registry(5, 'wrong'), sleep), /different bytes/)
  await assert.rejects(waitForRegistry(release.framework, v(5), () => registry(2, 'old'), sleep), /Timed out/)
})
