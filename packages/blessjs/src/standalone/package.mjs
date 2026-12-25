import { basename, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { crc32 } from 'node:zlib'
import { closeSync, openSync, readSync, copyFileSync, constants, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, chmodSync, writeFileSync } from 'node:fs'
import { buildApp } from '../build.mjs'
import { checkStandaloneRoutes } from '../routes.mjs'
import { bundle, diagnoseBundle } from './bundle.mjs'

const targets = ['darwin-arm64', 'linux-arm64', 'linux-x64']
const marker = Buffer.from('BLESS-SINGLE-EXECUTABLE!')
const version = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url))).version
const sha256 = data => createHash('sha256').update(data).digest('hex')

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

function extendLinkEdit(binary) {
  if (binary.readUInt32LE() !== 0xfeedfacf) throw Error('Unsupported macOS host format.')
  for (let at=32; at<32+binary.readUInt32LE(20); at+=binary.readUInt32LE(at+4)) {
    if (binary.readUInt32LE(at+4) < 8) throw Error('Invalid Mach-O command.')
    if (binary.readUInt32LE(at) !== 25 || binary.toString('ascii',at+8,at+18) !== '__LINKEDIT') continue
    const size = binary.length - Number(binary.readBigUInt64LE(at+40))
    binary.writeBigUInt64LE(BigInt(size),at+48)
    binary.writeBigUInt64LE(BigInt(Math.ceil(size/16384)*16384),at+32)
    return
  }
  throw Error('Missing __LINKEDIT segment in macOS host.')
}

function assemble(template, tmp, {data,count}, mac) {
  copyFileSync(template,tmp,constants.COPYFILE_EXCL)
  chmodSync(tmp,0o755)
  const codesign = (...args)=>execFileSync('/usr/bin/codesign',[...args,tmp],{stdio:'pipe'})
  if (mac) codesign('--remove-signature')
  const host = readFileSync(tmp)
  const offset = host.indexOf(marker)
  if (offset < 0 || host.lastIndexOf(marker) !== offset) throw Error('Incompatible Bless native host. Reinstall the standalone distribution.')
  const slot = offset + marker.length
  host.writeUInt32LE(1,slot)
  host.writeUInt32LE(count,slot+4)
  host.writeBigUInt64LE(BigInt(host.length),slot+8)
  host.writeBigUInt64LE(BigInt(data.length),slot+16)
  host.writeUInt32LE(crc32(data),slot+24)
  const binary = Buffer.concat([host,data])
  if (mac) extendLinkEdit(binary)
  writeFileSync(tmp,binary)
  if (mac) {
    codesign('-s','-','--timestamp=none','--identifier','org.bless.app')
    codesign('--verify','--strict')
  }
  const result = readFileSync(tmp)
  if (!result.subarray(host.length,host.length+data.length).equals(data)) throw Error('Packaging changed the embedded data.')
  return {bytes:result.length,hostBytes:host.length,sha256:sha256(result),payload:host.readUInt32LE(slot+24)}
}

// A rebuild can replace a previous Bless executable, including another
// supported architecture. Never overwrite a coincidentally named user file.
function checkDestination(path) {
  const stat = lstatSync(path, {throwIfNoEntry:false})
  if (!stat) return
  if (stat.isFile()) {
    const fd = openSync(path,constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
    try {
      const head = Buffer.alloc(Math.min(stat.size,16*1024*1024))
      const n = readSync(fd,head,0,head.length,0)
      const at = head.subarray(0,n).indexOf(marker)
      if (at > 0 && at+52 <= n && head.readUInt32LE(at+24) === 1 &&
          head.readBigUInt64LE(at+32) > BigInt(at+52)) return
    } finally { closeSync(fd) }
  }
  throw Error('Refusing to replace an unrelated file, directory or link at '+path+'. Move it before building.')
}

export async function buildStandalone(root, target = process.platform+'-'+process.arch) {
  const start = performance.now()
  const mac = target === 'darwin-arm64'
  if (!targets.includes(target)) throw Error('Use --target '+targets.join(', ')+'.')
  if (mac && process.platform !== 'darwin') throw Error('Build the macOS target on a Mac with codesign.')
  const native = join(import.meta.dirname,'../../bin/standalone',target)
  const template = join(native,'bless')
  if (!existsSync(template)) throw Error(`The installed Bless package has no ${target} host. Install a distribution with that target, or in the framework checkout run standalone/native/build.sh.`)
  const descriptor = JSON.parse(readFileSync(join(native,'host.json')))
  if (descriptor.target !== target || sha256(readFileSync(template)) !== descriptor.sha256)
    throw Error('The native host checksum does not match its build metadata. Reinstall Bless.')
  // Monorepo applications (including examples/shop) can inherit dependency
  // resolution from a workspace without declaring a package of their own.
  const pkgFile = join(root,'package.json')
  const pkg = existsSync(pkgFile) ? JSON.parse(readFileSync(pkgFile)) : {}
  const name = (pkg.name?.split('/').pop() || basename(root)).replace(/[^a-z0-9._-]+/gi,'-').replace(/^[.-]+/,'') || 'app'
  const out = join(root,'dist'), dest = join(out,name)
  const existing = lstatSync(out,{throwIfNoEntry:false})
  if (existing && !existing.isDirectory()) throw Error('Use a local dist directory. Remove the symlink or file first.')
  if (!existing) mkdirSync(out)
  checkDestination(dest)
  const tmp = join(out,'.bless-'+randomUUID())
  let result, packaging = false, dataHint
  try {
    await buildApp(root, async (dir,manifest) => {
      packaging = true
      const app = await bundle(root,manifest)
      const info = { name, version, target, engine:'standalone', blood:descriptor.blood, js:descriptor.js,
        sqlite:descriptor.sqlite, curl:descriptor.curl, mbedtls:descriptor.mbedtls, format:1, build:manifest.id, routes:manifest.routes.length, files:manifest.assets.length,
        packages:app.notices.map(({name,version,license})=>({name,version,license})) }
      const payload = contents(dir,manifest,app,info,readFileSync(join(native,'licenses.txt'),'utf8'))
      const report = join(dir,'standalone.json')
      const file = assemble(template,tmp,payload,mac)
      result = { ...info, ...file, output:'dist/'+name, hostSha256:descriptor.sha256,
        inputs:app.inputs.sort((a,b)=>b.bytes-a.bytes), totalMs:Math.round(performance.now()-start) }
      writeFileSync(report,JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'})
      if (app.inputs.some(file => file.bytes && file.path === 'blessjs/src/standalone/shims/sqlite.mjs')) {
        // This is advice, not a requirement. The application chooses its
        // own storage. Report candidate variable names without reading values.
        const names = new Set(Array.from(app.source.matchAll(/\bprocess\.env\.([A-Z][A-Z0-9_]{0,64}_(?:DB|SQLITE)(?:_PATH|_FILE)?)\b/g), m => m[1]))
        dataHint = 'SQLite · Keep persistent data in a writable private directory outside the app.'
        if (names.size) dataHint += ' Possible path settings · ' + [...names].slice(0,5).join(', ')
      }
      return () => {
        checkDestination(dest)
        renameSync(tmp,dest)
      }
    }).catch(async error => {
      if (!packaging) {
        const reason = await diagnoseBundle(root)
        if (reason && !error.message.includes(reason)) error.message += '\n'+reason
      }
      throw error
    })
    const count = result.routes === 1 ? '1 route' : result.routes + ' routes'
    console.log(`✦ Bless · ${count} · ${result.totalMs} ms\n  Blood ${result.blood} + ${result.js} · ${target} · ${result.bytes} bytes\n  Run ./dist/${name} --host 127.0.0.1 --port 3000\n  Report .bless/build/standalone.json`)
    if (dataHint) console.log('  ' + dataHint)
    return result
  } finally { rmSync(tmp,{force:true}) }
}
