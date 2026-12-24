// The benchmark runner installs into a new, offline scratch project.
// Edit only four private JS files in that project. No application code,
// native program, compiler configuration or browser code changes here.
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {realpathSync,lstatSync,writeFileSync} from 'node:fs'
import {area} from '../../frameworks/setup.mjs'
import {hash,replace,text,digest,save} from '../../vessel/shared.mjs'

const helper=String.raw`const measurements=[]
globalThis.__vesselCheckpoint=(label,flush=false)=>{
  measurements.push([label,performance.now()])
  if(flush){
    console.log('dev-phases '+JSON.stringify(measurements))
    measurements.length=0
  }
}
globalThis.__vesselCheckpoint('entry')
`
const mark=(name,done=false)=>'globalThis.__vesselCheckpoint('+JSON.stringify(name)+(done?',true':'')+')'
export function modify(file,source){
  let code=source
  const before=(needle,stage,done=false)=>{
    assert.equal(code.split(needle).length,2,needle)
    code=replace(code,needle,needle.match(/^ */)[0]+mark(stage,done)+'\n'+needle)
  }
  if(file.startsWith('bin/')){
    code=replace(code,'async function main() {',helper+'\nasync function main() {')
    before('  await serve({ root,','cli')
  }else if(file==='src/serve.mjs'){
    before("      const { development } = await import('./dev.mjs')",'setup')
    before('      dispose = await development(root, directory, onBuild)','imports')
    before("    if (runtime) return runtime.update(manifest,activation)",'table')
    before('      runtime = startRuntime({ directory, metadata, manifest, engine, changes })','runtime')
    before("    if (engine === 'blood' && !cancelled) {",'socket')
    before("    // A fast listen can complete in the same turn",'watch')
    before("    console.log(`✦ ","ready",true)
  }else if(file==='src/build.mjs'){
    before("      if (!dev || rescan || !discovered) discovered = discover(root)",'start')
    before('      if (key !== next || !contexts) {','plan')
    before("        contexts = await Promise.all(settings.map(option => esbuild.context(option)))",'bootstrap')
    before("      const results = await Promise.allSettled(contexts.map(context => context.rebuild()))",'contexts')
    before("      const memory = dev && devOutputs(",'bundle')
    before('      const nextBuild = assemble(',"memory")
    before('  const primary = partition([','routes')
    before('  const sections = primary.filter','index')
    before("  writeFileSync(join(dir, 'manifest.json')",'assets')
    before('      return nextBuild','manifest')
  }else if(file==='src/dev.mjs'){
    before('    await onBuild(initial, changes)','publish')
    before('    attach()\n    watchers.set','listener')
    before('        await onBuild(next, changes, !refresh)','publish')
    before('        remember(next)','install')
    code=replace(code,'        remember(next)\n        if (refresh) {',[
      '        remember(next)',
      "        globalThis.__vesselCheckpoint(refresh?'edit':'activate',true)",
      '        if (refresh) {'
    ].join('\n'))
  }else assert.fail(file)
  return code
}

export function install(dir,id,out){
  const former=id==='prior'
  assert(former||id==='vessel')
  const packageDir=join(dir,'node_modules',former?'blessjs':'vesseljs')
  assert(packageDir.startsWith(area+'/')&&realpathSync(packageDir)===packageDir)
  const receipts={}
  for(const f of ['bin/'+(former?'bless':'vessel')+'.mjs','src/dev.mjs','src/serve.mjs','src/build.mjs']){
    const file=join(packageDir,f)
    assert.equal(realpathSync(file),file)
    const s=lstatSync(file)
    assert(s.isFile()&&s.nlink===1)
    const original=text(file),code=modify(f,original)
    const copy=save(join(out,'sources',id,f+'.txt'),original)
    receipts[f]={original:digest(copy),modified:hash(code)}
    writeFileSync(file,code)
    assert.equal(digest(file),receipts[f].modified)
  }
  return receipts
}
