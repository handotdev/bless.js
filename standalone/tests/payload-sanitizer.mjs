// Use the shipping assembler to append a small, valid format 1 fixture.
// This covers the C payload reader, independently of the JavaScript engine.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assemble } from '../vessel/executable.mjs'

const items = [
  Buffer.from('0\tpage\t/\n__public\tpublic\t/sample.bin\t4\tapplication/octet-stream\tno-cache\n'),
  Buffer.from('void 0;'),
  Buffer.from('Fixture notices\n'),
  Buffer.from('{"build":"fixture"}\n'),
  Buffer.from([0, 1, 127, 128, 255])
]
const data = Buffer.concat(items.map(item => {
  const record = Buffer.alloc(item.length + 5)
  record.writeUInt32LE(item.length)
  item.copy(record, 4)
  return record
}))

const work = mkdtempSync(join(tmpdir(), 'vessel-payload-'))
try {
  const mac = process.platform === 'darwin'
  // Match lab/early-write's split. ASan stalls at startup on the development
  // Mac even with an empty program. Both Linux runners use both sanitizers.
  const sanitizers = mac ? 'undefined' : 'address,undefined'
  const host = join(work, 'host')
  const app = join(work, 'fixture')
  const engine = join(import.meta.dirname, '../engine')
  execFileSync('clang', [
    '-std=c11', mac ? '-D_DARWIN_C_SOURCE' : '-D_GNU_SOURCE',
    '-O1', '-g', '-Wall', '-Wextra', '-Werror', '-fno-omit-frame-pointer',
    '-fsanitize=' + sanitizers, '-fno-sanitize-recover=all',
    '-I', engine, join(engine, 'payload.c'), join(import.meta.dirname, 'payload-sanitizer.c'),
    '-lz', '-o', host
  ], { cwd: work, stdio: 'inherit' })
  const sha256 = createHash('sha256').update(readFileSync(host)).digest('hex')
  assemble(host, app, { data, count: items.length }, mac, { sha256 })
  const bytes = execFileSync(app, [], {
    cwd: work, stdio: ['ignore', 'pipe', 'inherit'], timeout: 10000, killSignal: 'SIGKILL'
  })
  assert.deepEqual(bytes, Buffer.concat(items))
  console.log('Verified payload open, read, copy and close with -fsanitize=' + sanitizers)
} finally {
  rmSync(work, { recursive: true, force: true })
}
