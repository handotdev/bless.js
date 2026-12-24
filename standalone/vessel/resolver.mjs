// Installed only in the Vessel server bundler. For large route tables use
// an in-memory graph to recognize repeated edges without making a JS ↔ Go
// round trip for every importer. Never persist resolutions across builds.
import {readFileSync} from 'node:fs'
import {builtinModules} from 'node:module'
import {dirname,join,resolve} from 'node:path'
import * as esbuild from 'esbuild'

const safe = p => typeof p === 'string' && p.length > 0 && !/[?#\0]/.test(p)
const key = (from,kind,name) => from+'\0'+kind+'\0'+name

function packagePolicy(root){
  const memo=new Map()
  function ordinary(dir){
    if(memo.has(dir))return memo.get(dir)
    if(dir!==root&&!dir.startsWith(root+'/'))return false
    let enabled
    try{
      // Preserve explicit package tree-shaking contracts, including ones
      // inherited from a package boundary above a nested app directory.
      const pkg=JSON.parse(readFileSync(join(dir,'package.json'),'utf8'))
      enabled=!Object.hasOwn(pkg,'sideEffects')
    }catch(error){
      enabled=error.code==='ENOENT'&&dir!==root&&ordinary(dirname(dir))
    }
    memo.set(dir,enabled)
    return enabled
  }
  return file=>ordinary(dirname(file))
}

export async function planResolution(root,manifest,entry,options){
  if(manifest.routes.length<64)return
  const inputs=new Set()
  for(const route of manifest.routes){
    for(const f of [...route.layouts,route.file])inputs.add(resolve(root,f))
  }
  try{
    // The probe never executes app code or contributes output bytes. The
    // real linker below keeps the original plugin's interop and diagnostics.
    const probe=await esbuild.build({...options,plugins:[],loader:{'.css':'empty'},
      minify:false,legalComments:'none',logOverride:{},external:['node:*',...builtinModules]})
    const entryFile=resolve(root,entry),normal=packagePolicy(root)
    const map=new Map(),direct=new Set(),uses=new Map(),shared=new Map()
    for(const [file,input] of Object.entries(probe.metafile.inputs)){
      if(!safe(file)||input.with)continue
      const from=resolve(root,file)
      for(const edge of input.imports){
        if(edge.external||edge.with||!safe(edge.original)||!safe(edge.path))continue
        const path=resolve(root,edge.path)
        if(from===entryFile&&edge.kind==='dynamic-import'&&path===edge.original&&
            inputs.has(path)&&normal(path)){
          direct.add(path)
          continue
        }
        const id=key(from,edge.kind,edge.original)
        map.set(id,!map.has(id)||map.get(id)===path?path:null)
        uses.set(path,(uses.get(path)??0)+1)
      }
    }
    return async (args,lookup)=>{
      if(args.namespace!=='file'||!safe(args.path)||!args.importer||
         (args.with&&Object.keys(args.with).length))return lookup()
      const from=resolve(root,args.importer)
      if(from===entryFile&&args.kind==='dynamic-import'&&direct.has(args.path))
        return {path:args.path,sideEffects:true,namespace:'file',errors:[]}
      const expected=map.get(key(from,args.kind,args.path))
      if(!expected||uses.get(expected)<2)return lookup()
      // Get all flags from the original resolver. A suffix, warning or
      // unexpected destination disqualifies the result from reuse.
      const id=key(expected,args.kind,'')
      const pending=shared.get(id)
      if(!pending){
        const found=lookup()
        shared.set(id,found)
        return found
      }
      const result=await pending
      if(result.path===expected&&result.namespace==='file'&&!result.external&&
         !result.suffix&&!result.errors.length&&!result.warnings.length)return result
      return lookup()
    }
  }catch{
    // Use the ordinary resolver whenever the graph cannot be obtained.
    // Only the guarded build may report success or give a diagnostic.
    return undefined
  }
}
