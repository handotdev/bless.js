// Generate static HTML with the same React tree and hydration data as Vessel's server.
import {
  constants, copyFileSync, lstatSync, mkdirSync, mkdtempSync, readdirSync,
  readFileSync, renameSync, rmSync, writeFileSync
} from 'node:fs'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'

process.env.NODE_ENV = 'production'
const root = process.cwd()
const build = join(root, '.vessel/build')
const dist = join(root, 'dist')
const inventory = join(root, '.vessel/static-files.json')
const read = file => JSON.parse(readFileSync(file, 'utf8'))

// The checkout starter uses the bundled SDK. The npm starter pins vessel-react.
const sdk = read('package.json').dependencies['vessel-react'] ? 'vessel-react' : 'vesseljs'
const source = new URL('./src/', import.meta.resolve(sdk + '/package.json'))
const { buildApp } = await import(new URL('build.mjs', source))
const { pageTree } = await import(new URL('tree.mjs', source))
const { htmlDocument } = await import(new URL('document.mjs', source))
const { renderToString } = await import('react-dom/server')

function checkRoutes(routes) {
  for (const route of routes) {
    const reason = route.kind !== 'page' ? 'API handler'
      : route.pattern.includes('[') ? 'dynamic route'
      : route.loader ? 'server loader' : null
    if (reason) throw Error(`Cannot export ${route.pattern} (${reason}). Use npm run build and npm start on a server.`)
  }
  if (!routes.some(route => route.pattern === '/')) throw Error('Add app/page.tsx to export a homepage.')
}

// Standalone executables can also live in dist/. Never replace unrelated files.
function publish(stage) {
  const files = readdirSync(stage, { recursive: true })
  const previous = lstatSync(dist, { throwIfNoEntry: false })
  if (previous) {
    if (!previous.isDirectory()) throw Error('Move the file or symlink at dist/ before exporting.')
    const owned = new Set(lstatSync(inventory, { throwIfNoEntry: false }) ? read(inventory) : [])
    for (const file of readdirSync(dist, { recursive: true })) {
      if (!owned.has(file)) throw Error(`Move dist/${file} outside dist/ before exporting. It is not part of the previous export.`)
    }
    renameSync(dist, stage + '.old')
  }
  try {
    renameSync(stage, dist)
  } catch (error) {
    if (previous) renameSync(stage + '.old', dist)
    throw error
  }
  if (previous) rmSync(stage + '.old', { recursive: true })
  writeFileSync(inventory, JSON.stringify(files))
}

async function exportSite() {
  const { manifest } = await buildApp(root)
  checkRoutes(manifest.routes)
  const stage = mkdtempSync(join(root, '.vessel/export-'))
  try {
    // Only publish the compiler's browser and public assets. Server modules,
    // compressed sidecars, manifests and traces stay in the private build.
    for (const { kind, file, path } of manifest.assets) {
      const client = kind === 'asset' && file.startsWith('client/') && path === '/_bless/' + file.slice(7)
      const asset = kind === 'public' && file === 'public' + path
      if ((!client && !asset) || path.split('/').includes('..')) throw Error('Unexpected asset ' + path)
      const out = join(stage, path)
      mkdirSync(dirname(out), { recursive: true })
      copyFileSync(join(build, file), out, constants.COPYFILE_EXCL)
    }
    for (const route of manifest.routes) {
      const modules = await Promise.all(route.server.map(file => import(pathToFileURL(join(build, file)))))
      const markup = renderToString(pageTree(modules, null))
      const state = JSON.stringify({ build: manifest.id, route: route.browser, index: manifest.index, data: null })
      const out = join(stage, route.pattern, 'index.html')
      mkdirSync(dirname(out), { recursive: true })
      if (lstatSync(out, { throwIfNoEntry: false })) throw Error(`A public file conflicts with the page at ${route.pattern}.`)
      writeFileSync(out, htmlDocument(markup, state, manifest, route), { flag: 'wx' })
    }
    publish(stage)
    const count = manifest.routes.length
    console.log(`✦ Vessel · Exported ${count} static ${count === 1 ? 'page' : 'pages'} to dist/`)
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

await exportSite().catch(error => {
  console.error('Vessel · ' + error.message)
  process.exitCode = 1
})
