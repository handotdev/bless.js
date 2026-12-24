import { execFileSync } from 'node:child_process'
import { build } from 'esbuild'
import { strict as assert } from 'node:assert'
import { join } from 'node:path'
const dir=join(process.cwd(),'.work/standalone/probe')
await build({
  banner:{js:'globalThis.TextEncoder = class { encode(text="") { return encodeBytes(text) } };'},
  stdin:{contents:`
    import React from 'react'
    import { renderToString } from 'react-dom/server.edge'
    const App = () => React.createElement('h1',null,globalThis.name)
    new Promise(resolve=>{globalThis.ready=resolve}).then(()=>{globalThis.markup=renderToString(React.createElement(App))})
  `,resolveDir:process.cwd()},
  define:{'process.env.NODE_ENV':'"production"'},bundle:true,minify:true,platform:'browser',outfile:join(dir,'proof.js')
})
const output=execFileSync(join(dir,'proof'),[join(dir,'proof.js')],{encoding:'utf8'})
assert.equal(output,'<h1>λ &amp; ☕</h1>\n<h1>second</h1>\n')
console.log(output.trim())
