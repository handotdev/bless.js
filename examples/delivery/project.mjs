// Create an editable version of Side A outside the workspace dependency
// graph. Use the actual compact installer, lockfile and vendored preview SDK.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { createDemo } from './create.mjs'

const stage=resolve(import.meta.dirname,'../../.work/npm-release')
const read=file=>JSON.parse(readFileSync(file,'utf8'))
const {compact}=read(join(stage,'preview/manifest.json'))
const {framework}=read(join(stage,'manifest.json'))
const target=resolve(process.argv[2] ?? '.work/side-a')
function checked(file,item) {
  const bytes=readFileSync(file)
  assert.equal(bytes.length,item.size)
  assert.equal('sha512-'+createHash('sha512').update(bytes).digest('base64'),item.integrity)
  return bytes
}
assert.equal(compact.version,framework.version)
assert.match(compact.filename,/^create-vessel-app-[a-z0-9.-]+\.tgz$/)
const archive=checked(join(stage,'preview/compact',compact.filename),compact)
const scratch=mkdtempSync(join(stage,'side-a-'))
try {
  execFileSync('tar',['-xzf','-','-C',scratch],{input:archive})
  const app=join(scratch,'starter',basename(target))
  const cli=join(scratch,'package/bin/create-vessel-app.mjs')
  execFileSync(process.execPath,[cli,app,'--no-install'],{cwd:scratch})
  const sdk='vendor/vessel-react.tgz'
  checked(join(app,sdk),framework)
  const lock=read(join(app,'package-lock.json'))
  assert.equal(lock.packages['node_modules/vessel-react'].integrity,framework.integrity)
  createDemo(target,'vessel-react')
  mkdirSync(join(target,'vendor'))
  for (const path of ['package.json','package-lock.json','.gitignore',sdk])
    copyFileSync(join(app,path),join(target,path))
  appendFileSync(join(target,'.gitignore'),'*.sqlite*\n')
  copyFileSync(join(import.meta.dirname,'PLAYGROUND.md'),join(target,'README.md'))
  copyFileSync(resolve(import.meta.dirname,'../../LICENSE'),join(target,'LICENSE'))
  console.log('Created Side A with Vessel '+framework.version+' at '+target)
} finally { rmSync(scratch,{recursive:true,force:true}) }
