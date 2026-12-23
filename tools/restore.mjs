// Restore the tested executables in a fresh checkout without a Blood toolchain.
// Never replace a developer's own native build.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const { framework,native } = JSON.parse(readFileSync('artifacts/manifest.json'))
const archive = join('artifacts',framework.file)
assert.equal(digest(readFileSync(archive)),framework.sha256,'Runtime tarball checksum mismatch')
mkdirSync('native/bin',{recursive:true})
for (const {file,sha256} of native) {
  assert.match(file,/^bless-(darwin|linux)-arm64$/)
  const binary = execFileSync('tar',['-xOzf',archive,'package/bin/'+file],{maxBuffer:4*1024*1024})
  assert.equal(digest(binary),sha256)
  const dest = join('native/bin',file)
  if (!existsSync(dest)) writeFileSync(dest,binary,{mode:0o755,flag:'wx'})
  else assert.equal(digest(readFileSync(dest)),sha256,`Preserving another native build at ${dest}. Use tools/stage.mjs to test it.`)
}
await import('./stage.mjs')
