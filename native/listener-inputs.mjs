// The source checkout needs only these three small programs and the native
// notices. Keep this reader usable without the compiler or standalone SDK.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { bloodVersion } from './toolchain.mjs'

const directory = join(import.meta.dirname,'prebuilt')
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const platforms = ['darwin-arm64','linux-arm64','linux-x64']
export const notices = ['LICENSE','THIRD-PARTY-NOTICES.md','UNICODE-LICENSE.txt']

export function readListeners(release = JSON.parse(readFileSync(join(directory,'manifest.json')))) {
  assert.equal(release.blood,bloodVersion)
  assert.deepEqual(Object.keys(release.listeners),platforms)
  assert.deepEqual(Object.keys(release.listenerBuild.archives),platforms)
  const files = new Map()
  for (const target of platforms) {
    const archive = readFileSync(join(directory,'listeners',target+'.gz'))
    assert.equal(digest(archive),release.listenerBuild.archives[target],'Listener archive checksum mismatch for '+target)
    const binary = gunzipSync(archive,{maxOutputLength:4 << 20})
    assert.equal(digest(binary),release.listeners[target],'Listener checksum mismatch for '+target)
    files.set(target,binary)
  }
  return files
}
