// Check local Markdown paths in a Git export as well as a developer tree.
// Network references and shell commands are outside this check.
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, resolve, relative, isAbsolute } from 'node:path'
import assert from 'node:assert/strict'

const sources = ['.', 'bench', 'native', 'native/experiments', 'examples/shop', 'packages/create-bless/template',
  'evidence', 'evidence/first', 'evidence/shop', 'evidence/soak', 'evidence/review']
const files = sources.flatMap(dir => readdirSync(dir).filter(f=>f.endsWith('.md')).map(f=>resolve(dir,f)))
const prose = path=>readFileSync(path,'utf8').replace(/^```[^]*?^```[ \t]*$/gm,'')
const headings = path=>[...prose(path).matchAll(/^#+ (.+)$/gm)].map(([,heading])=>
  heading.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu,'').replaceAll(' ','-'))
const errors=[]
let checked=0
for (const file of files) {
  for (const [,href] of prose(file).matchAll(/\]\(([^)\n ]+)\)/g)) {
    if (/^(?:https?:|mailto:)/i.test(href)) continue
    const [name,hash]=href.split('#')
    const path=name ? resolve(dirname(file), decodeURIComponent(name)) : file
    const target=relative('.',path)
    const message=relative('.',file)+' → '+href
    if (isAbsolute(name) || target.startsWith('../') || /(^|\/)(\.work|node_modules|\.bless)\//.test(target)) {
      errors.push('Outside the distributed source · '+message)
    } else if (!existsSync(path)) {
      errors.push('Missing path · '+message)
    } else if (hash && path.endsWith('.md') && !headings(path).includes(decodeURIComponent(hash))) {
      errors.push('Missing heading · '+message)
    }
    checked++
  }
}
assert.deepEqual(errors,[])
console.log(files.length+' project guides · '+checked+' local links and anchors verified')
