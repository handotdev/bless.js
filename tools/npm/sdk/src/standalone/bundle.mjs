import { createHash } from 'node:crypto'
import { planResolution } from './resolver.mjs'
import { readFileSync } from 'node:fs'
import { isBuiltin } from 'node:module'
import { dirname, extname, join, relative, resolve } from 'node:path'
import * as esbuild from 'esbuild'
import { styles } from '../compile-plugins.mjs'
import { specializeDocument } from '../static-view.mjs'
import { discover } from '../routes.mjs'
import { inspectSource, shims, common, shimFile } from './compiler-inputs.mjs'
import { packageNotices } from './compiler-notices.mjs'

const here = import.meta.dirname
const documentModule = join(here, '../document.mjs')
const fallback = 'For Node dependencies use vessel build and vessel start. Both HTTP listeners run app code in Node.js.'
const entry = 'bless-bootstrap.mjs'
const checked = JSON.parse(readFileSync(join(here,'prechecked.json')))

function prechecked(path, contents) {
  const at = path.lastIndexOf('/node_modules/')
  if (at < 0) return false
  const name = path.slice(at + '/node_modules/'.length)
  return Object.hasOwn(checked, name) && createHash('sha256').update(contents).digest('hex') === checked[name]
}

// Literal import() calls let esbuild link every dependency into this script,
// but only evaluate an application's modules once a request selects them.
function bootstrap(root, manifest) {
  const {id, index, boot} = manifest
  const routes = manifest.routes.map(({id,kind,pattern,loader,seconds,js,browser})=>
    ({id,kind,pattern,loader,seconds,js,browser}))
  const modules = manifest.routes.map(route => {
    const imports = [...route.layouts,route.file].map(file => `import(${JSON.stringify(join(root,file))})`)
    return `${JSON.stringify(route.id)}: () => Promise.all([${imports.join(',')}])`
  })
  return [
    `import ${JSON.stringify(join(here,'globals.mjs'))}`,
    `import { install } from ${JSON.stringify(join(here,'renderer.mjs'))}`,
    `install(${JSON.stringify({id,index,boot,routes})}, {${modules.join(',')}})`
  ].join('\n')
}

function label(root, file) {
  if (file === entry) return '(bootstrap)'
  const absolute = resolve(root,file)
  const framework = join(here,'..')
  if (absolute.startsWith(framework+'/')) return 'vessel-react/src/'+relative(framework,absolute)
  return relative(root,absolute).replace(/^(?:\.\.\/)+node_modules\//,'node_modules/')
}

function runtimePlugin(root, manifest, files, parents, plan) {
  const resolving = {}
  const reject = text => ({ errors:[{text}] })
  for (const route of manifest.routes) {
    for (const layout of route.layouts) {
      const path = resolve(root,layout)
      if (!parents.has(path)) parents.set(path,resolve(root,route.file))
    }
  }
  return { name:'bless-standalone', setup(build) {
    build.onResolve({filter:/.*/},async args=>{
      if (args.pluginData === resolving) return
      // The portable util package depends on inherits. Its Node entry
      // requires util again while it is still being initialized. Select
      // the package's browser entry on this edge only.
      const specifier = args.path === 'inherits' && args.importer.endsWith('/node_modules/util/util.js')
        ? 'inherits/inherits_browser.js' : args.path
      if (args.kind === 'require-resolve')
        return reject('require.resolve needs a filesystem. Use a literal import instead.')
      if (isBuiltin(specifier) || specifier.startsWith('node:')) {
        const name = specifier.replace(/^node:/,'')
        if (!shims.has(name))
          return reject(`Unsupported Node import "${specifier}". Use a Web API or a portable package.`)
        if (common.has(name) && args.kind === 'require-call') return {path:name, namespace:'bless-common'}
        if (args.kind !== 'import-statement' && !(common.has(name) && args.kind === 'dynamic-import'))
          return reject(`Use a named ESM import from "${specifier}" to select a supported standalone API.`)
        return { path:join(here,'shims',shimFile(name)) }
      }
      if (/\.node(?:[?#]|$)/i.test(specifier))
        return reject(`Native addon "${specifier}" requires Node. Choose a pure JavaScript replacement.`)

      // Remember the real resolution, including TypeScript aliases, package
      // exports and re-exports, so even errors in dependencies identify a page.
      const lookup = () => build.resolve(specifier,{
        importer:args.importer, namespace:args.namespace, resolveDir:args.resolveDir,
        kind:args.kind, with:args.with, pluginData:resolving
      })
      const result = await (plan ? plan(args, lookup) : lookup())
      if (result.errors.length) return {errors:result.errors}
      if (result.external || result.namespace !== 'file')
        return reject(`Cannot ship external module "${specifier}". Import a local file or an installed package.`)
      if (result.path.endsWith('.node'))
        return reject(`"${specifier}" resolves to a native Node addon. Choose a pure JavaScript replacement.`)
      if (args.importer && args.importer !== resolve(root,entry) && !parents.has(result.path))
        parents.set(result.path,args.importer)
      return { path:result.path, sideEffects:result.sideEffects, suffix:result.suffix }
    })
    build.onLoad({filter:/.*/,namespace:'bless-common'},({path})=>({
      contents:'module.exports = require(' + JSON.stringify('./shims/'+shimFile(path)) + ').default',
      loader:'js', resolveDir:here
    }))
    build.onLoad({ filter:/\.[cm]?[jt]sx?$/, namespace:'file' }, ({path})=>{
      const source = readFileSync(path,'utf8')
      const contents = path === documentModule ? specializeDocument(source, manifest.routes) : source
      // Only the exact bytes inspected during SDK packaging can reuse that
      // result. Resolution, linkage and license collection always run.
      try { if (!prechecked(path, contents)) inspectSource(root,path,contents,files) }
      catch (error) { return { errors:[{ text:error.message, location:{file:relative(root,path)} }] } }
      const loader = extname(path).slice(1).replace(/^[cm]/,'')
      return {contents,loader,resolveDir:dirname(path)}
    })
  } }
}

function diagnostic(root, parents, message) {
  const {location,text} = message
  if (!location?.file) return text
  const chain = []
  let at = resolve(root,location.file)
  const seen = new Set()
  while (at && at !== resolve(root,entry) && !seen.has(at)) {
    seen.add(at)
    chain.unshift(label(root,at))
    at = parents.get(at)
  }
  const line = location.line ? `:${location.line}:${location.column+1}` : ''
  return chain.length ? `${chain.join(' → ')}${line} - ${text}` : text
}

export async function bundle(root,manifest) {
  const files = new Map(), parents = new Map()
  let result
  try {
    const options = {
      absWorkingDir:root, tsconfig:join(root,'tsconfig.json'),
      stdin:{contents:bootstrap(root,manifest), sourcefile:entry, resolveDir:root},
      bundle:true, splitting:false, write:false, metafile:true, outfile:'standalone.js',
      platform:'neutral', mainFields:['module','main'], conditions:['edge-light','production'],
      format:'iife', target:'es2022', minify:true, jsx:'automatic',
      define:{ 'process.env.NODE_ENV':'"production"', __BLESS_DEV__:'false' },
      logLevel:'silent', legalComments:'inline',
      logOverride:{
        'unsupported-require-call':'error','unsupported-dynamic-import':'error',
        'empty-import-meta':'error', 'indirect-require':'error',
        'require-resolve-not-external':'error', 'import-is-undefined':'error'
      },
    }
    const plan = await planResolution(root,manifest,entry,options)
    result = await esbuild.build({...options,
      plugins:[runtimePlugin(root,manifest,files,parents,plan),styles(root,false)]
    })
  } catch (error) {
    if (!error.errors) throw error
    const messages = error.errors.slice(0,4).map(item=>diagnostic(root,parents,item))
    throw Error(`Cannot build a standalone executable.\n${messages.join('\n')}\n${fallback}`)
  }
  const output = result.metafile.outputs['standalone.js']
  if (result.outputFiles.length !== 1 || !output || output.imports.length)
    throw Error(`Standalone requires one fully linked JS file. ${fallback}`)

  const inputs = Object.entries(output.inputs).map(([file,value])=>({path:label(root,file),bytes:value.bytesInOutput}))
  let source = result.outputFiles[0].text
  if (files.size) {
    const sorted = [...files].sort(([a],[b])=>a<b ? -1 : a>b ? 1 : 0)
    for (const [name,content] of sorted) inputs.push({path:name,bytes:Buffer.byteLength(content),kind:'text'})
    source = `globalThis.__blessFiles=Object.freeze(${JSON.stringify(Object.fromEntries(sorted))});\n`+source
  }
  const notices = packageNotices(root, [...Object.keys(output.inputs), ...(manifest.browserInputs ?? [])])
  return { source, inputs, notices }
}

// Enrich a preliminary build failure, for example a local native addon
// whose extension the ordinary Node-target bundler could not load.
export async function diagnoseBundle(root) {
  try { await bundle(root, discover(root)) }
  catch (error) { return error.message }
}
