// Supply the exact packaged program through stdin to the diagnostic harness.
// The separate Blood and container checks exercise the production file reader.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { crc32 } from 'node:zlib'

const [binary,driver]=process.argv.slice(2)
const bytes=readFileSync(binary)
const slot=bytes.indexOf('BLESS-SINGLE-EXECUTABLE!')+24
assert(slot>24)
const start=Number(bytes.readBigUInt64LE(slot+8))
const len=Number(bytes.readBigUInt64LE(slot+16))
const payload=bytes.subarray(start,start+len)
assert.equal(crc32(payload),bytes.readUInt32LE(slot+24))
const first=payload.readUInt32LE(0)+5
const routes=payload.toString('utf8',4,first-1).split('\n').map(row=>row.split('\t'))
const app=payload.subarray(first+4,first+4+payload.readUInt32LE(first))
const testingDatabase=routes.some(([,kind,p])=>kind==='api'&&p==='/test')
const paths=testingDatabase?['/test']:['/','/health','/throws','/problem']
const keys=paths.map(path=>routes.find(([,kind,p])=>p===path&&['page','api'].includes(kind))[0])
console.log('Input',createHash('sha256').update(bytes).digest('hex'))
console.log('Program',createHash('sha256').update(app).digest('hex'))
const docker=driver.startsWith('docker:')
const args=docker ? ['run','--rm','-i','--network','none','--user','65532:65532','--read-only','--cap-drop=ALL',
  '--tmpfs','/tmp:rw,nosuid,nodev,size=64m','--workdir','/tmp',
  '--security-opt','no-new-privileges','--pull=never',driver.slice(7),'/build/.work/standalone/sanitizer-address,undefined/cycles',...keys] : keys
const cwd=mkdtempSync(join(tmpdir(),'vessel-boundary-'))
let result
try{
  result=spawnSync(docker?'docker':resolve(driver),args,{input:app,cwd,encoding:'utf8',
    env:{PATH:process.env.PATH,LANG:'en_US.UTF-8',DOCKER_CONFIG:process.env.DOCKER_CONFIG},timeout:120000})
}finally{rmSync(cwd,{recursive:true,force:true})}
assert.ifError(result.error)
if(result.status!==0||result.stderr.trim()&&!result.stderr.trim().split('\n').every(s=>/Bless · (load|render|api) failed/.test(s))) {
  console.error(result.stderr.slice(-2800))
  throw Error('Unexpected harness or sanitizer result '+(result.signal??result.status))
}
console.log(result.stdout.trim())
