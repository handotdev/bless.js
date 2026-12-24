// The server link consumes the completed graph and the same source tree
// as TypeScript. Neither depends on the other's result. Type-check, link
// and output preparation all have to succeed before publishing anything.
import {replace} from './shared.mjs'

const overlap=`    const graph = build.run().then(manifest => ({
      manifest, bundleMs: Math.round(performance.now() - start)
    }))
    const types = Promise.resolve().then(() => typeCheck(root))
    // Observe each rejection immediately, including a synchronous missing
    // tsconfig error. Failed compiles have no graph to pass to the linker.
    const linked = prepareRelease && graph.then(({manifest}) => prepareRelease(manifest), () => undefined)
    const results = await Promise.allSettled([graph, types, linked])
    const errors = results.slice(0, 2).filter(r => r.status === 'rejected').map(r => diagnostic(r.reason))`

export function pipeline(file,before){
  let code=before
  if(file==='src/build.mjs'){
    code=replace(code,'export async function buildApp(root, stageRelease) {',
      'export async function buildApp(root, stageRelease, prepareRelease) {')
    code=replace(code,/    const results = await Promise\.allSettled\(\[\n      build\.run\(\)[^]*?    const errors = results\.filter[^\n]*/,overlap)
    code=replace(code,'await stageRelease?.(stage, manifest)','await stageRelease?.(stage, manifest, results[2])')
  }
  if(file==='src/standalone/package.mjs'){
    code=replace(code,'await buildApp(root, async (dir,manifest) => {','await buildApp(root, async (dir,manifest,linked) => {')
    code=replace(code,'      const app = await bundle(root,manifest)',
      "      if (linked.status === 'rejected') throw linked.reason\n      const app = linked.value")
    code=replace(code,'    }).catch(async error => {','    }, manifest => bundle(root,manifest)).catch(async error => {')
  }
  return code
}
