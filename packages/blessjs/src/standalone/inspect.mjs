import {closeSync,constants,fstatSync,openSync,readFileSync,readSync} from 'node:fs'
import {join} from 'node:path'

// An observation is scoped to the executable payload and route pattern. No
// path parameter, query, header, cookie or body is stored, even as a hash.
export function packaged(directory,build) {
  if (build.dev) return
  try {
    const report=JSON.parse(readFileSync(join(directory,'standalone.json'),'utf8'))
    if (report.build !== build.id || report.engine !== 'standalone') return
    const {target,js,blood,sqlite,curl,mbedtls,output,bytes,hostBytes,sizes,sha256,payload,packages}=report
    const largest=report.inputs.filter(item=>item.bytes>0).slice(0,6)
    return {target,js,blood,sqlite,curl,mbedtls,output,bytes,hostBytes,sizes,sha256,payload,packages,largest}
  } catch { return undefined }
}

export function lastObservation(directory,app,route) {
  if (!app) return null
  const file=process.env.BLESS_TRACE_FILE || join(directory,'..','standalone.jsonl')
  let fd
  try {
    fd=openSync(file,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK)
    const info=fstatSync(fd)
    if (!info.isFile()) return null
    const size=Math.min(info.size,256*1024)
    const bytes=Buffer.alloc(size)
    const n=readSync(fd,bytes,0,size,info.size-size)
    for (const line of bytes.toString('utf8',0,n).split('\n').reverse()) {
      let row
      try { row=JSON.parse(line) } catch { continue }
      if (row?.payload!==app.payload || row.route!==route || !['html','api','data'].includes(row.kind)) continue
      if (!/^[A-Z]{0,16}$/.test(row.method) || !/^[a-z]{1,16}$/.test(row.cache) ||
          !Number.isInteger(row.status) || !Number.isSafeInteger(row.at)) continue
      const timings={}
      for (const key of ['routing','ingress','handler','modules','load','render'])
        timings[key]=Number.isFinite(row[key]) && row[key]>=0 ? row[key] : null
      return {engine:'standalone',scope:'route pattern',at:new Date(row.at*1000).toISOString(),
        route,method:row.method,kind:row.kind,status:row.status,timings,
        reuse:{decision:row.cache,reason:'recorded by the embedded renderer'}}
    }
  } catch { /* Diagnostics are optional even when a volume is read-only. */ }
  finally { if (fd!==undefined) closeSync(fd) }
  return null
}
