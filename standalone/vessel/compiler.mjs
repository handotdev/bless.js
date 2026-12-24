import {replace} from './shared.mjs'

// Keep the small-app linker unchanged. The plan is private to one build,
// including speculative diagnostics. Never load the planner during HMR.
export function optimizeLinker(source){
  let code="import { planResolution } from './resolver.mjs'\n"+source
  code=replace(code,'function runtimePlugin(root, manifest, files, parents)',
    'function runtimePlugin(root, manifest, files, parents, plan)')
  code=replace(code,'const result = await build.resolve(specifier,{','const lookup = () => build.resolve(specifier,{')
  code=replace(code,'      if (result.errors.length)',
    '      const result = await (plan ? plan(args, lookup) : lookup())\n      if (result.errors.length)')
  code=replace(code,'    result = await esbuild.build({','    const options = {')
  code=replace(code,`      plugins:[runtimePlugin(root,manifest,files,parents),styles(root,false)]
    })`,`    }
    const plan = await planResolution(root,manifest,entry,options)
    result = await esbuild.build({...options,
      plugins:[runtimePlugin(root,manifest,files,parents,plan),styles(root,false)]
    })`)
  return code
}
