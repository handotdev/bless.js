import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { strict as assert } from 'node:assert'
import './stage.mjs'

const home = process.cwd()
const standalone = process.argv.includes('--standalone')
const output = resolve(standalone ? 'standalone/artifacts/packages' : 'artifacts')
mkdirSync(resolve('.work'),{recursive:true})
const staging = mkdtempSync(resolve('.work/pack-'))
const scaffolder = standalone ? join(staging,'create-bless') : resolve('packages/create-bless')
if (standalone) {
  for (const file of ['package.json','bin','template'])
    cpSync(resolve('packages/create-bless',file),join(scaffolder,file),{recursive:true})
}
const runtime = join(scaffolder,'runtime')
const env = {
  PATH: process.env.PATH, HOME: staging, npm_config_cache: join(home, '.work/npm'),
  npm_config_userconfig: '/dev/null', npm_config_update_notifier: 'false', npm_config_audit: 'false', npm_config_fund: 'false'
}
const npm = (cwd, args) => execFileSync('npm', [...args, '--ignore-scripts','--offline'], { cwd, env, encoding: 'utf8' })
const digest = path => createHash('sha256').update(readFileSync(path)).digest('hex')
mkdirSync(output, { recursive: true })
mkdirSync(runtime, { recursive: true })
function pack(name) {
  const [meta] = JSON.parse(npm(name==='create-bless'?scaffolder:resolve('packages', name), ['pack','--json','--pack-destination', staging]))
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
  // Only the local package's integrity changes between builds. Re-resolving
  // transitive ranges makes packs depend on the author's npm metadata cache.
  const lock = JSON.parse(readFileSync('packages/create-bless/locked-deps.json'))
  const pinned = lock.packages['node_modules/blessjs']
  const core = JSON.parse(readFileSync('packages/blessjs/package.json'))
  const starter = JSON.parse(readFileSync('packages/create-bless/template/package.json'))
  for (const field of ['version','dependencies','peerDependencies','engines'])
    assert.deepEqual(pinned[field],core[field],'Refresh starter dependencies after changing the runtime '+field)
  for (const field of ['version','dependencies','devDependencies','name'])
    assert.deepEqual(lock.packages[''][field],starter[field],'Refresh starter dependencies after changing the template '+field)
  assert.equal(pinned.resolved, 'file:vendor/blessjs.tgz')
  pinned.integrity = 'sha512-' + createHash('sha512').update(readFileSync(vendor)).digest('base64')
  for (const [key, dependency] of Object.entries(lock.packages)) {
    if (key === '' || key === 'node_modules/blessjs') continue
    assert.ok(key.startsWith('node_modules/') && dependency.resolved?.startsWith('https://registry.npmjs.org/') && dependency.integrity, key)
  }
  writeFileSync(join(runtime,'starter-lock.json'),JSON.stringify(lock,null,2)+'\n')
  const generator = pack('create-bless')
  for (const path of ['runtime/blessjs.tgz','runtime/starter-lock.json','template/app/page.tsx','template/package.json','template/tsconfig.json'])
    assert.ok(generator.files.includes(path), 'Missing ' + path)
  const native = readdirSync('packages/blessjs/bin').filter(f => f.startsWith('bless-') && !f.endsWith('.next')).map(file => ({
    file, sha256: digest(join('packages/blessjs/bin',file))
  }))
  for (const item of native) assert.ok(framework.files.includes('bin/' + item.file))
  const inventory = { framework, generator, native }
  if (standalone) {
    inventory.hosts = []
    for (const file of framework.files.filter(file=>file.endsWith('/host.json') && file.startsWith('bin/standalone/'))) {
      const host = JSON.parse(readFileSync(join('packages/blessjs',file)))
      const base = 'bin/standalone/'+host.target
      for (const part of ['bless','licenses.txt','host.json']) assert.ok(framework.files.includes(base+'/'+part))
      assert.equal(digest(join('packages/blessjs',base,'bless')),host.sha256)
      inventory.hosts.push(host)
    }
    assert(inventory.hosts.some(h=>h.target===process.platform+'-'+process.arch),'Run standalone/native/build.sh before packaging.')
  }
  for (const pkg of [framework, generator]) {
    copyFileSync(join(staging, pkg.file), join(output, pkg.file))
    console.log(`${pkg.file} · ${pkg.size} bytes · ${pkg.sha256}`)
  }
  writeFileSync(join(output, 'manifest.json'), JSON.stringify(inventory,null,2) + '\n')
  writeFileSync(join(output, 'SHA256SUMS'), [framework,generator].map(p => p.sha256 + '  ' + p.file).join('\n') + '\n')
} finally { rmSync(staging, { recursive:true, force:true }) }
