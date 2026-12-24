// Experimental only. The regular development bootstrap already supplies
// React and React DOM. Reuse the matching development JSX runtime there as
// well. A custom JSX source and a second physical React install stay intact.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {lstatSync,realpathSync,writeFileSync} from 'node:fs'
import {area} from '../../frameworks/setup.mjs'
import {artifacts,digest,json,save,text,replace,hash} from '../../vessel/shared.mjs'

export function variant(f,input){
  if(f==='src/build.mjs'){
    const body=replace(input,"    [require.resolve('react-dom/client'), 'ReactDOMClient']",
      "    [require.resolve('react-dom/client'), 'ReactDOMClient'],\n    [require.resolve('react/jsx-dev-runtime'), 'JSXDevRuntime']")
    return replace(body,'(index|client)\\.js$', '(index|client|jsx-dev-runtime)\\.js$')
  }
  assert.equal(f,'src/dev-deps.mjs')
  return replace(input,'globalThis.__blessRefresh.dependencies = { React, ReactDOM, ReactDOMClient }',
    "import JSXDevRuntime from 'react/jsx-dev-runtime'\n\nglobalThis.__blessRefresh.dependencies = { React, ReactDOM, ReactDOMClient, JSXDevRuntime }")
}
export function apply(dir,arm,out){
  const base=join(dir,'node_modules/vesseljs')
  assert(base.startsWith(area+'/')&&realpathSync(base)===base)
  assert(['vessel','shared'].includes(arm))
  const {members}=json(join(artifacts,'packages/manifest.json')).framework
  const receipt={}
  for(const f of ['src/build.mjs','src/dev-deps.mjs']){
    const file=join(base,f),info=lstatSync(file)
    assert.equal(realpathSync(file),file)
    assert(info.isFile()&&info.nlink===1)
    const raw=text(file)
    assert.equal(hash(raw),members[f])
    if(arm==='vessel')save(join(out,'original',f+'.txt'),raw)
    else writeFileSync(file,variant(f,raw))
    receipt[f]=digest(file)
  }
  return receipt
}
