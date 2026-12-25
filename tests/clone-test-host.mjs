import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, constants, copyFileSync, existsSync, lstatSync, renameSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { digest, json, root } from './support.mjs'

// Only a verified host inside a disposable test installation may be
// replaced. The reference is read-only and the clone is a private file.
export function cloneTestHost(file, platform) {
  const base = process.env.VESSEL_BENCH_HOSTS
  if (!base) return
  const sha = json(join(root,'standalone/production/packages/manifest.json')).hosts[platform].sha256
  assert(lstatSync(file).isFile())
  assert.equal(digest(file),sha)
  const clone = file+'.clone'
  const original = join(resolve(base),platform,'vessel')
  assert(lstatSync(original).isFile())
  assert(!existsSync(clone))
  if (process.platform === 'darwin') execFileSync('/bin/cp',['-c',original,clone])
  else copyFileSync(original,clone,constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE_FORCE)
  assert(lstatSync(clone).isFile())
  assert.equal(digest(clone),sha)
  chmodSync(clone,statSync(file).mode & 0o777)
  renameSync(clone,file)
}
