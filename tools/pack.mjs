import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import './stage.mjs'

const home = process.cwd()
const output = resolve('artifacts')
const runtime = resolve('packages/create-bless/runtime')
const staging = mkdtempSync(resolve('.work/pack-'))
const env = {
  PATH: process.env.PATH, HOME: staging, npm_config_cache: join(home, '.work/npm'),
  npm_config_userconfig: '/dev/null', npm_config_update_notifier: 'false', npm_config_audit: 'false', npm_config_fund: 'false'
}
const npm = (cwd, args) => execFileSync('npm', [...args, '--ignore-scripts','--offline'], { cwd, env, encoding: 'utf8' })
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex')
mkdirSync(output, { recursive: true })
mkdirSync(runtime, { recursive: true })
function pack(name) {
  const [meta] = JSON.parse(npm(resolve('packages', name), ['pack','--json','--pack-destination', staging]))
  const files = meta.files.map(file => file.path)
  assert.ok(files.every(file => !file.includes('node_modules/') && !file.includes('.work/') && !file.includes('.bless/')))
  const path = join(staging, meta.filename)
  return { name, file: meta.filename, sha256: digest(path), size: meta.size, files }
}

try {
  const framework = pack('blessjs')
  assert.ok(framework.files.includes('bin/notices/LICENSE'))
  assert.ok(framework.files.includes(`bin/bless-${process.platform}-${process.arch}`))
  const vendor = join(runtime,'blessjs.tgz')
  copyFileSync(join(staging, framework.file), vendor)
  const fixture = join(staging,'starter')
  mkdirSync(join(fixture,'vendor'),{recursive:true})
  copyFileSync(vendor, join(fixture,'vendor/blessjs.tgz'))
  copyFileSync('packages/create-bless/template/package.json', join(fixture,'package.json'))
  npm(fixture, ['install','--package-lock-only','--workspaces=false'])
  const lock = JSON.parse(readFileSync(join(fixture,'package-lock.json')))
  assert.equal(lock.packages['node_modules/blessjs'].resolved, 'file:vendor/blessjs.tgz')
  for (const [key, dependency] of Object.entries(lock.packages)) {
    if (key === '' || key === 'node_modules/blessjs') continue
    assert.ok(key.startsWith('node_modules/') && dependency.resolved?.startsWith('https://registry.npmjs.org/') && dependency.integrity, key)
  }
  copyFileSync(join(fixture,'package-lock.json'), join(runtime,'starter-lock.json'))
  const generator = pack('create-bless')
  for (const path of ['runtime/blessjs.tgz','runtime/starter-lock.json','template/app/page.tsx','template/package.json','template/tsconfig.json'])
    assert.ok(generator.files.includes(path), 'Missing ' + path)
  const native = readdirSync('packages/blessjs/bin').filter(f => f.startsWith('bless-') && !f.endsWith('.next')).map(file => ({
    file, sha256: digest(join('packages/blessjs/bin',file))
  }))
  for (const item of native) assert.ok(framework.files.includes('bin/' + item.file))
  const inventory = { framework, generator, native }
  for (const pkg of [framework, generator]) {
    copyFileSync(join(staging, pkg.file), join(output, pkg.file))
    console.log(`${pkg.file} · ${pkg.size} bytes · ${pkg.sha256}`)
  }
  writeFileSync(join(output, 'manifest.json'), JSON.stringify(inventory,null,2) + '\n')
  writeFileSync(join(output, 'SHA256SUMS'), [framework,generator].map(p => p.sha256 + '  ' + p.file).join('\n') + '\n')
} finally { rmSync(staging, { recursive:true, force:true }) }
