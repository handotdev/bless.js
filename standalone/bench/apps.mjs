import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { constants, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { gzipSync } from 'node:zlib'
import { appPath, generate, root } from '../../bench/fixture.mjs'
import { provenance, sha } from '../../bench/system.mjs'
import { probes } from './config.mjs'

export const probeBody = '<main>ok</main>'
const read = path=>readFileSync(path,'utf8')
const digest = data=>createHash('sha256').update(data).digest('hex')
const put = (path,data)=>{
  mkdirSync(dirname(path),{recursive:true})
  writeFileSync(path,data)
}

function files(dir) {
  return readdirSync(dir,{recursive:true,withFileTypes:true})
    .filter(entry=>entry.isFile())
    .map(entry=>join(entry.parentPath,entry.name)).sort()
}

function tree(dir) {
  const hash = createHash('sha256')
  let bytes = 0
  const list = files(dir)
  for (const file of list) {
    hash.update(relative(dir,file)+'\0'+sha(file)+'\0')
    bytes += statSync(file).size
  }
  return {bytes,files:list.length,sha256:hash.digest('hex')}
}

export function machine(config) {
  const host = provenance(config.engines)
  host.hashes['Node executable'] = sha(process.execPath)
  const paths = ['standalone/bench','packages/blessjs/src/standalone','standalone/native','standalone/engine','native/src']
  for (const dir of paths) for (const file of files(join(root,dir))) {
    if (/\.(mjs|c|h|sh|blood)$/.test(file)) host.hashes[relative(root,file)] = sha(file)
  }
  const native = join(root,'packages/blessjs/bin/standalone',process.platform+'-'+process.arch)
  const release = join(root,'standalone/artifacts/packages')
  if (existsSync(release)) for (const file of files(release)) host.hashes[relative(root,file)] = sha(file)
  for (const file of ['bless','host.json','licenses.txt']) {
    const path = join(native,file)
    if (existsSync(path)) host.hashes[relative(root,path)] = sha(path)
  }
  if (existsSync(join(native,'host.json'))) host.standalone = JSON.parse(read(join(native,'host.json')))
  return host
}

// Never regenerate the checked-out fixtures or delete their build caches.
export function prepare(dir, target, config) {
  const next = target === 'next'
  const source = appPath(target)
  mkdirSync(dir,{recursive:true})
  for (const file of ['package.json','tsconfig.json',...(next ? ['next.config.mjs','package-lock.json','next-env.d.ts'] : [])]) {
    if (file === 'next-env.d.ts' && !existsSync(join(source,file))) continue
    cpSync(join(source,file),join(dir,file))
  }
  if (next) {
    // Turbopack is rooted at the project by its checked-in configuration.
    // Keep its pinned modules inside that boundary, outside timed builds.
    cpSync(join(source,'node_modules'),join(dir,'node_modules'),{
      recursive:true, verbatimSymlinks:true, mode:constants.COPYFILE_FICLONE
    })
  }
  const fixture = generate(target,config.pages,dir)
  const additions = []
  if (config.workloads.includes('delay')) {
    const original = read(join(dir,'app/records/[slug]/page.tsx'))
    const start = next ? '  return <View data=' : '  return readRecord('
    assert.ok(original.includes(start),'The upstream loader changed. Review the delay fixture.')
    put(join(dir,'app/delay/[slug]/page.tsx'),original.replace(start,
      `  await new Promise<void>(resolve => setTimeout(resolve, ${config.delayMs}))\n`+start))
    additions.push('delay')
  }
  if (config.workloads.some(name=>probes.includes(name))) {
    assert.ok(!next)
    const react = 'import { createElement } from "react"\nimport { renderToString } from "react-dom/server"\n'
    const route = value=>`export function GET() {
  return new Response(${value}, { headers: {"content-type":"text/html; charset=utf-8"} })
}\n`
    put(join(dir,'public/pair.html'),probeBody)
    put(join(dir,'app/api/pair/route.ts'),route(JSON.stringify(probeBody)))
    put(join(dir,'app/api/render/route.ts'),react+route('renderToString(createElement("main", null, "ok"))'))
    additions.push(...probes)
  }
  return {...fixture, additions, app:tree(join(dir,'app')), public:tree(join(dir,'public'))}
}

export function artifact(dir, target) {
  if (target === 'next') return {
    buildId:read(join(dir,'.next/BUILD_ID')).trim(),
    browser:tree(join(dir,'.next/static')), server:tree(join(dir,'.next/server'))
  }
  const folder = join(dir,'.bless/build')
  const manifest = JSON.parse(read(join(folder,'manifest.json')))
  const build = {buildId:manifest.id,browser:tree(join(folder,'client')),server:tree(join(folder,'server'))}
  if (target !== 'standalone') return build
  const report = JSON.parse(read(join(folder,'standalone.json')))
  assert.match(report.output,/^dist\/[A-Za-z0-9_][A-Za-z0-9_.-]*$/)
  const bytes = readFileSync(join(dir,report.output))
  assert.equal(report.build,manifest.id)
  assert.equal(bytes.length,report.bytes)
  assert.equal(digest(bytes),report.sha256)
  const {inputs,...metadata} = report
  return {...build,executable:{...metadata,gzip6:gzipSync(bytes,{level:6}).length}}
}
