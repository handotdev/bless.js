// The metafile reports a module's contribution before compression. Group
// third-party inputs by package, and retain one shortest static import path.
// Gzip deltas are computed only for the whole initial JS graph.
const platform = new Set(['react','react-dom','scheduler','react-refresh','blessjs'])
function identify(path) {
  const suffix = path.split('node_modules/').at(-1)
  if (path !== suffix) {
    const name = suffix.split('/').slice(0,suffix[0] === '@' ? 2 : 1).join('/')
    return platform.has(name) ? null : name
  }
  return path.startsWith('..') || path.startsWith('bless-style:') ? null : path
}

export function contributors(meta, files, entryPoints) {
  const amounts = new Map()
  for (const file of files) for (const [path, value] of Object.entries(meta.outputs[file].inputs)) {
    const name = identify(path)
    if (!name || !value.bytesInOutput) continue
    amounts.set(name,(amounts.get(name) ?? 0)+value.bytesInOutput)
  }
  const chains = new Map()
  const reached = new Map(entryPoints.map(file=>[file,[file]]))
  for (const [path,chain] of reached) {
    const name = identify(path)
    if (!name) continue
    if (!chains.has(name)) chains.set(name,chain)
    for (const dep of meta.inputs[path]?.imports ?? []) {
      if (dep.external || dep.kind === 'dynamic-import' || reached.has(dep.path)) continue
      const target = identify(dep.path)
      if (target) reached.set(dep.path,target===name ? chain : [...chain,target])
    }
  }
  return [...amounts].map(([file,bytes])=>({file,bytes,chain:chains.get(file) ?? []})).sort((a,b)=>b.bytes-a.bytes)
}

export function compareBuilds(prior, routes, byURL) {
  if (!prior?.routes || !prior?.assets) return
  const oldRoutes = new Map(prior.routes.map(r=>[r.file,r]))
  const oldAssets = new Map(prior.assets.map(a=>[a.path,a]))
  const weight = (route, assets) => route.js.reduce((n,path)=>n + (assets.get(path)?.gzip ?? NaN),0)
  for (const route of routes) {
    const old = oldRoutes.get(route.file)
    if (!route.js || !old?.js) continue
    const delta = weight(route,byURL) - weight(old,oldAssets)
    if (!Number.isFinite(delta) || delta===0) continue
    const amounts = new Map(old.contributors?.map(c=>[c.file,c.bytes]))
    let largest
    if (prior.footprint === 1 && delta>0) for (const item of route.contributors) {
      const growth = item.bytes - (amounts.get(item.file) ?? 0)
      if (growth > (largest?.growth ?? 0)) largest = { file:item.file, chain:item.chain, growth }
    }
    route.change = { from:prior.id, gzipDeltaBytes:delta, largestIncrease:largest ?? null }
  }
}
