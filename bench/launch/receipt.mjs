import {readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join,relative} from 'node:path'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
const [input,output]=process.argv.slice(2)
const hash=f=>createHash('sha256').update(readFileSync(f)).digest('hex')
const files=(folder,include)=>Object.fromEntries(readdirSync(folder,{recursive:true,withFileTypes:true})
 .filter(f=>f.isFile()).map(f=>join(f.parentPath,f.name)).sort()
 .filter(p=>include(relative(folder,p))).map(p=>[relative(folder,p),hash(p)]))
const sources=files(input,p=>p.startsWith('apps/')||p.startsWith('bench/'))
for(const component of Object.keys(sources).filter(k=>k.startsWith('bench/')))assert.equal(sources[component],hash(component))
const pins=JSON.parse(readFileSync(join(input,'apps/vessel/package-lock.json'))).packages['node_modules/vessel-react']
const receipt={
 fixtureCommit:execFileSync('git',['log','-1','--format=%H','--','bench/fixture.mjs','bench/shared','bench/http.mjs','bench/next','standalone/frameworks/fixture.mjs','standalone/frameworks/locks','standalone/frameworks/router-node.mjs'],{encoding:'utf8'}).trim(),
 package:{version:pins.version,url:pins.resolved,integrity:pins.integrity},
 toolchain:{node:hash(join(input,'node.tgz')),atomic:hash(join(input,'libatomic.so.1'))},
 buildScripts:files('bench/launch',p=>['stage.mjs','build.sh','boot.sh','worker.mjs'].includes(p)),
 sources
}
writeFileSync(output,JSON.stringify(receipt,null,2)+'\n')
console.log(Object.keys(sources).length,'input files recorded',pins.version)
