import { basename, join } from 'node:path'
import { assemble, checkDestination, prepareHost } from './executable.mjs'
import { Worker } from 'node:worker_threads'
import { randomUUID } from 'node:crypto'
import { runtime } from './runtime.mjs'
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { out as terminal } from '../../bin/terminal.mjs'
import { buildApp } from '../build.mjs'
import { checkStandaloneRoutes } from '../routes.mjs'
import { bundle, diagnoseBundle } from './bundle.mjs'

const version = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url))).version

// Append length-prefixed, NUL-terminated items to the reusable native host.
// The NUL is for the engine's source reader. It is never part of an HTTP reply.
function contents(dir, manifest, app, info, nativeLicenses) {
  checkStandaloneRoutes(manifest)
  const notices = [nativeLicenses,...app.notices.map(n=>`${n.name} ${n.version} (${n.license})\n${n.text}`)].join('\n\n')
  const items = [null, Buffer.from(app.source), Buffer.from(notices), null]
  const lines = manifest.routes.map(r=>[r.id,r.kind,r.pattern])
  let assets = 0, compressed = 0
  for (const file of manifest.assets) {
    const {kind,path,type,cache} = file
    const content = readFileSync(join(dir,file.file))
    if (content.length !== file.bytes) throw Error(`Asset changed during packaging at ${path}`)
    const row = [kind === 'asset' ? '__assets' : '__public',kind,path,items.length,type,cache]
    assets += content.length
    items.push(content)
    if (file.compressed) {
      row.push(items.length)
      const encoded = readFileSync(join(dir,file.compressed))
      // zlib records the builder's OS in gzip byte 9. A cross-build
      // packages the same asset on either host. Use RFC 1952's default
      // OS value for this private copy, leaving ordinary builds alone.
      // Accept only inventory's plain gzip header (including no FHCRC).
      if (encoded.length !== file.gzip || encoded.length < 18 || encoded.readUInt32LE(0) !== 0x00088b1f)
        throw Error(`Unexpected gzip asset during packaging at ${path}`)
      encoded[9] = 255
      compressed += encoded.length
      items.push(encoded)
    }
    lines.push(row)
  }
  if (lines.some(row=>row.some(field=>/[\0\t\n\r]/.test(field))))
    throw Error('Standalone route and asset names cannot contain control characters.')
  items[0] = Buffer.from(lines.map(row=>row.join('\t')).join('\n')+'\n')
  info.sizes = { routes:items[0].length, server:items[1].length, licenses:items[2].length, assets, compressed }
  items[3] = Buffer.from(JSON.stringify(info,null,2)+'\n')
  const length = items.reduce((n,item)=>n+5+item.length,0)
  if (items.length > 131072 || length > 1024**3) throw Error('Standalone payload exceeds 1 GiB or 131072 entries. Move large assets to external storage.')
  const data = Buffer.allocUnsafe(length)
  let pos = 0
  for (const item of items) {
    pos = data.writeUInt32LE(item.length,pos)
    pos += item.copy(data,pos)
    data[pos++] = 0
  }
  return {data,count:items.length}
}

// Removing the template signature on macOS can overlap compilation. Wait
// for exit even on a failed build so cleanup never races the writer. Errors
// become values immediately and are reported only if the app itself builds.
function startMacHost(template,tmp,descriptor) {
  let worker
  try {
    worker = new Worker(new URL('./prepare-mac.mjs',import.meta.url),{
      workerData:{template,tmp,descriptor},execArgv:[]
    })
  } catch (error) {
    // A worker is an optimization. Restricted environments can still run
    // the same checks synchronously before assembly.
    if (['ERR_WORKER_INIT_FAILED','ERR_ACCESS_DENIED','EAGAIN'].includes(error.code)) return
    throw error
  }
  return new Promise(resolve=>{
    let ready, failure
    worker.once('message',result=>{ready=result})
    worker.once('error',error=>{failure=error})
    worker.once('exit',code=>{
      if (code || !ready) failure ??= Error('Standalone runtime preparation stopped before completion.')
      resolve({ready,failure})
    })
  })
}

export async function buildStandalone(root, target = process.platform+'-'+process.arch, { offline } = {}) {
  const start = performance.now()
  const mac = target === 'darwin-arm64'
  if (mac && process.platform !== 'darwin') throw Error('Build the macOS target on a Mac with codesign.')
  // Monorepo applications (including examples/shop) can inherit dependency
  // resolution from a workspace without declaring a package of their own.
  const pkgFile = join(root,'package.json')
  const pkg = existsSync(pkgFile) ? JSON.parse(readFileSync(pkgFile)) : {}
  const name = (pkg.name?.split('/').pop() || basename(root)).replace(/[^a-z0-9._-]+/gi,'-').replace(/^[.-]+/,'') || 'app'
  const out = join(root,'dist'), dest = join(out,name)
  const existing = lstatSync(out,{throwIfNoEntry:false})
  if (existing && !existing.isDirectory()) throw Error('Use a local dist directory. Remove the symlink or file first.')
  if (!existing) mkdirSync(out)
  const tmp = join(out,'.vessel-'+randomUUID())
  // Fetch a missing target while compiling. Capture failures immediately and
  // join the worker on every exit path before removing its private output.
  const preparation = runtime(root, target, {
    offline,
    prepareCopy({ template, descriptor }) {
      checkDestination(dest,descriptor.locator)
      if (mac) return startMacHost(template,tmp,descriptor)
    }
  }).catch(failure => ({failure}))
  let result, packaging = false, dataHint
  try {
    await buildApp(root, async (dir,manifest,linked) => {
      packaging = true
      if (linked.status === 'rejected') throw linked.reason
      const { template, descriptor, licenses, ready, failure } = await preparation
      if (failure) throw failure
      const app = linked.value
      const info = { name, framework:'Vessel', version, target, shared:descriptor.shared, components:descriptor.components, engine:'standalone', blood:descriptor.blood, js:descriptor.js,
        sqlite:descriptor.sqlite, curl:descriptor.curl, mbedtls:descriptor.mbedtls, format:1, build:manifest.id, routes:manifest.routes.length, files:manifest.assets.length,
        packages:app.notices.map(({name,version,license})=>({name,version,license})) }
      const payload = contents(dir,manifest,app,info,licenses)
      const report = join(dir,'standalone.json')
      const identity = ready ?? prepareHost(template,tmp,mac,descriptor)
      const file = assemble(tmp,payload,mac,descriptor,identity)
      result = { ...info, ...file, output:'dist/'+name, hostSha256:descriptor.sha256,
        inputs:app.inputs.sort((a,b)=>b.bytes-a.bytes), totalMs:Math.round(performance.now()-start) }
      writeFileSync(report,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'})
      if (app.inputs.some(file => file.bytes && file.path === 'vessel-react/src/standalone/shims/sqlite.mjs')) {
        // This is advice, not a requirement. The application chooses its
        // own storage. Report candidate variable names without reading values.
        const names = new Set(Array.from(app.source.matchAll(/\bprocess\.env\.([A-Z][A-Z0-9_]{0,64}_(?:DB|SQLITE)(?:_PATH|_FILE)?)\b/g), m => m[1]))
        dataHint = 'SQLite · Keep persistent data in a writable private directory outside the app.'
        if (names.size) dataHint += ' Possible path settings · ' + [...names].slice(0,5).join(', ')
      }
      return () => {
        checkDestination(dest,descriptor.locator)
        renameSync(tmp,dest)
      }
    }, manifest => bundle(root,manifest)).catch(async error => {
      if (!packaging) {
        const reason = await diagnoseBundle(root)
        if (reason && !error.message.includes(reason)) error.message += '\n'+reason
      }
      throw error
    })
    if (terminal.interactive) return { ...result, dataHint }
    const count = result.routes === 1 ? '1 route' : result.routes + ' routes'
    console.log(`✦ Vessel · ${count} · ${result.totalMs} ms\n  Blood ${result.blood} + ${result.js} · ${target} · ${result.bytes} bytes\n  Run ./dist/${name} --host 127.0.0.1 --port 3000\n  Report .vessel/build/standalone.json`)
    if (dataHint) console.log('  ' + dataHint)
    return result
  } finally {
    await preparation
    rmSync(tmp,{force:true})
  }
}
