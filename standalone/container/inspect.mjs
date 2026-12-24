// Run once in a separate, read-only observation container sharing the test
// process namespace. No signals, tracing options or elevated capabilities.
import {readFileSync,readdirSync,readlinkSync} from 'node:fs'
const file = name=>readFileSync('/proc/1/'+name,'utf8')
let files
try { files=readdirSync('/proc/1/fd').map(fd=>readlinkSync('/proc/1/fd/'+fd)).sort() }
catch(error) { files=error.code }
const mappings=[...new Set(file('maps').split('\n').map(line=>line.match(/\s+(\/.*)$/)?.[1]).filter(Boolean))]
const status=Object.fromEntries(file('status').split('\n').filter(v=>/^(Uid|Gid|Threads|Seccomp|NoNewPrivs|CapEff|VmRSS):/.test(v)).map(line=>line.split(/:\s+/)))
const tcp=file('net/tcp').trim().split('\n').slice(1).map(line=>{
  const [,local,remote,state,,,,,,inode]=line.trim().split(/\s+/)
  return {local,remote,state,inode}
})
const processInfo={exe:readlinkSync('/proc/1/exe'),cwd:readlinkSync('/proc/1/cwd'),status,files,mappings,tcp}
process.stdout.write(JSON.stringify(processInfo))
