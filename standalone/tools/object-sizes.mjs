// Measure the VM and SQLite before native linking. These object sizes
// include symbols and relocations and cannot be summed into a release size.
import assert from 'node:assert/strict'
import {statSync} from 'node:fs'
import {join} from 'node:path'
import {root,digest,json} from '../../tests/support.mjs'
const native=join(root,'standalone/evidence/native')
const report=json(join(native,'cpu-a/build.json'))
const lib=join(root,'.work/standalone/lib')
const build='standalone/engine/deps.sh'
const target=process.platform+'-'+process.arch
assert.equal(target,'darwin-arm64')
assert.equal(digest(join(root,build)),report.source[build])
const archive={}
for(const [path,hash] of Object.entries(report.archive)) {
  if(!/\/(?:qjs|sqlite)-/.test(path))continue
  assert.equal(digest(join(root,path)),hash)
  archive[path]=hash
}
assert.equal(Object.keys(archive).length,2)
const groups={quickjs:['dtoa.o','libregexp.o','libunicode.o','quickjs.o'],sqlite:['sqlite3.o']}
const components={}
for(const [name,members] of Object.entries(groups)){
  const objects=members.map(file=>({file,sha256:digest(join(lib,file)),bytes:statSync(join(lib,file)).size}))
  components[name]={objects,bytes:objects.reduce((n,obj)=>n+obj.bytes,0)}
}
const measured={target,description:'Pre-link objects from a local deps.sh build using the same pinned archives. Includes symbols and relocation records.',
  source:digest(import.meta.filename),build:report.source[build],archive,components,staticLibrary:digest(join(lib,'libvm.a'))}
console.log(JSON.stringify(measured,null,2))
