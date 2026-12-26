// Report the conservative decision made *after* server-only bindings
// disappear. Never quote source text or data in a build diagnostic.
export function viewReason(ast, layout = false) {
  if (ast.program.directives.some(node => node.value.value === 'use client'))
    return 'explicit "use client" directive'
  if (ast.comments?.some(comment => /@jsx/i.test(comment.value))) return 'custom JSX settings'
  for (const item of ast.program.body) {
    if (item.type !== 'ImportDeclaration' || item.importKind === 'type') continue
    if (!item.specifiers.length) {
      if (!item.source.value.endsWith('.css')) return 'side-effect import'
      continue
    }
    if (item.source.value === 'react') {
      const hook = item.specifiers.find(spec => spec.importKind !== 'type' &&
        /^use[A-Z]\w*$/.test(spec.imported?.name))
      if (hook) return `React hook import (${hook.imported.name})`
    }
    return 'a browser import that cannot be isolated'
  }
  return layout ? 'layout needs more than a single static children slot' :
    'the view contains behavior outside the supported HTML and independent component checks'
}

export function delivery(route, policies, plain) {
  if (!route.js.length) return {mode:'html',reason:'HTML and native browser behavior cover this page'}
  if (route.stream) return {mode:'full',reason:'React streams the page and hydrates its Suspense boundaries'}
  if (route.widgets) return {mode:'islands',reason:'Only the independent React components hydrate'}
  for (const file of [...route.layouts,route.file]) {
    const policy = policies.get(file)
    if (plain.has(file)) continue
    const reason = policy.reason ?? (policy.widgets ?
      'could not verify all component modules and their imports' : 'custom JSX runtime or nonstandard import resolution')
    return {mode:'full',reason:`${file} · ${reason}`}
  }
  return {mode:'full',reason:'the complete page needs React'}
}

// A budget counts the actual response body for each initial JS file with
// gzip accepted. Tiny or incompressible chunks are served at their raw size.
// The graph already deduplicates common chunks. Do not charge the separate
// navigation index, CSS, images, later imports or inline JSON.
export function checkBudgets(routes, assets, budget) {
  const pages = new Map(routes.filter(route => route.kind === 'page').map(route => [route.pattern,route]))
  for (const key of Object.keys(budget)) if (key !== '*' && !pages.has(key))
    throw Error(`vessel.config.json: maxInitialJsBytes has no matching page for ${key}. Use the exact route pattern from app/.`)
  const failures = []
  for (const [pattern,route] of pages) {
    const limit = budget[pattern] ?? budget['*']
    if (limit === undefined) continue
    const size = route.js.reduce((total,path) => {
      const asset = assets.get(path)
      return total + (asset.compressed ? asset.gzip : asset.bytes)
    },0)
    route.maxInitialJsBytes = limit
    if (size > limit) failures.push(
      `  ${pattern} uses ${size} B of initial JavaScript, ${size-limit} B over the ${limit} B limit.\n    ${route.delivery.reason}`)
  }
  if (failures.length) throw Error([
    'Initial JavaScript exceeds maxInitialJsBytes in vessel.config.json (gzip accepted).',
    ...failures.slice(0,8), ...(failures.length > 8 ? [`  And ${failures.length-8} more pages.`] : []),
    'Check shared layouts and imports, or isolate interactive controls in their own containers.'
  ].join('\n'))
}
