// Validate all distributed standalone guide links. No network is used.
import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs'
import {dirname,join,relative,resolve} from 'node:path'
import {root} from '../../tests/support.mjs'
const base=join(root,'standalone')
const source=path=>readFileSync(path,'utf8').replace(/^\x60{3}[^]*?^\x60{3}[ \t]*$/gm,'')
const headings=path=>[...source(path).matchAll(/^#+ (.+)$/gm)].map(([,heading])=>
  heading.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu,'').replaceAll(' ','-'))
const inventory=['','bench','deploy','examples/label-maker','examples/reading-list','examples/drizzle','examples/website','lab/recovery','lab/backlog','lab/early-write','lab/latency','lab/apple','lab/hosts','lab/compiler','lab/wake','lab/drivers','lab/routes','lab/frames','lab/development','vessel','vessel/starter','frameworks'].map(dir=>join(base,dir))
for(const dir of readdirSync(join(base,'evidence/bench'),{withFileTypes:true})){
  if(dir.isDirectory()&&dir.name.startsWith('release-'))inventory.push(join(dir.parentPath,dir.name))
}
const docs=inventory.flatMap(dir=>readdirSync(dir).filter(n=>n.endsWith('.md')).map(name=>join(dir,name)))
const errors=[]
let checked=0
for(const file of docs)for(const [,ref] of source(file).matchAll(/\]\(([^)\n ]+)\)/g)){
  if(/^(https?:|mailto:)/.test(ref))continue
  const [path,hash]=ref.split('#')
  const full=path?resolve(dirname(file),decodeURIComponent(path)):file
  const name=relative(root,full)
  const permitted=!name.startsWith('../')&&!name.split('/').some(p=>['.git','.work','node_modules','.bless'].includes(p))
  const ok=permitted && existsSync(full)&&(!hash||!full.endsWith('.md')||headings(full).includes(decodeURIComponent(hash)))
  if(!ok)errors.push(relative(root,file)+' → '+ref)
  else if(statSync(full).isFile() && ref.endsWith('.md'))assert(statSync(full).size>0)
  checked++
}
assert.deepEqual(errors,[])
console.log('Verified',checked,'local references in',docs.length,'standalone guides')
