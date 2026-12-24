// Produce a relocatable, offline test archive. Only fixed binary names and
// public test inputs enter the archive. No workspace, cached dependencies,
// environment, previous results or project database are copied.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {chmodSync} from 'node:fs'
import {join} from 'node:path'
import {copy,digest,file,files,label,make,print,root,save} from '../vessel/shared.mjs'
import {inspect} from './inspect.mjs'

const [tag,from='current',name=tag]=process.argv.slice(2)
const target='linux-x64'
const report=inspect(tag,from,[target])
const {host,abi,apps}=report.architectures[target]
const out=make(join(root,'.work/p0/kits',label(name)))
const base='vessel-'+report.version+'-linux-x64'
const dir=make(join(out,base))
const metadata={schema:1,version:report.version,manifest:report.manifest,target,host,abi,apps:{}}
for(const app of ['stress','portable','record-shop','faults']){
  assert(apps[app],app)
  const dest=copy(join(root,'.work/p0',tag,target,app),join(dir,'bin',app))
  assert.equal(digest(dest),apps[app].sha256)
  chmodSync(dest,0o755)
  metadata.apps[app]=apps[app]
}
for(const f of ['README.md','verify.py','verify.sh']){
  const path=copy(join(import.meta.dirname,'native-x64',f),join(dir,f))
  chmodSync(path,f==='verify.sh'?0o755:0o644)
}
save(join(dir,'release.json'),print(metadata))
save(join(dir,'SHA256SUMS'),files(dir).map(f=>digest(join(dir,f))+'  '+f+'\n').join(''))
const archive=join(out,base+'.tar.gz')
// Some tar implementations timestamp the outer gzip header even when
// every member has a fixed time. Set both layers explicitly, sort names,
// and keep owner names, xattrs, UID and directory modes out of the inputs.
execFileSync('python3',['-I','-B','-S','-c',String.raw`
import gzip, pathlib, sys, tarfile
base = pathlib.Path(sys.argv[1])
with open(sys.argv[2], 'xb') as output:
    with gzip.GzipFile(filename='', mode='wb', fileobj=output, mtime=0, compresslevel=6) as zipped:
        with tarfile.open(fileobj=zipped, mode='w|', format=tarfile.USTAR_FORMAT) as tar:
            for name in ['.', 'bin'] + sys.argv[3:]:
                entry = tarfile.TarInfo((pathlib.Path(base.name) / name).as_posix())
                entry.uname = entry.gname = 'root'
                entry.uid = entry.gid = entry.mtime = 0
                if name in ('.', 'bin'):
                    entry.type = tarfile.DIRTYPE
                    entry.mode = 0o755
                    tar.addfile(entry)
                else:
                    entry.mode = 0o755 if name.startswith('bin/') or name == 'verify.sh' else 0o644
                    entry.size = (base / name).stat().st_size
                    with (base / name).open('rb') as data:
                        tar.addfile(entry, data)
`,dir,archive,...files(dir)])
const list=execFileSync('tar',['-tzf',archive],{encoding:'utf8'}).trim().split('\n')
assert.deepEqual(list.filter(f=>!f.endsWith('/')).sort(),files(dir).map(f=>base+'/'+f))
save(archive+'.sha256',digest(archive)+'  '+base+'.tar.gz\n')
const reference={archive:file(archive),manifest:metadata.manifest,inventory:digest(join(dir,'SHA256SUMS')),
  release:metadata.version,host,apps:Object.fromEntries(Object.entries(metadata.apps).map(([k,r])=>[k,r.sha256]))}
save(join(out,'reference.json'),print(reference))
console.log(JSON.stringify(reference))
