#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'

const help = `✦ Bless · React framework, built with Blood

  bless dev                       Edit a local app with React refresh
  bless build                     Check types and build for production
  bless export                    Prerender public pages into dist/
    --concurrency <n>              Render 1 to 16 paths at a time per route (default 1)
    --force                        Replace dist/ even if its files have changed
  bless build --standalone        Package an executable in dist/ (optional --target darwin-arm64|linux-arm64|linux-x64)
  bless start                     Serve a completed build
  bless explain /path [--json]    Inspect a build and its last local trace

  dev and start try the first free port starting at 3000.
  -p, --port overrides PORT. Use 0 for an OS-assigned port.
  Both commands accept --host 127.0.0.1 and --engine blood|node.
  Use dev --debug to print private exception messages in the terminal.
  Blood is the default. Use --engine node to select the direct Node adapter.`

async function main() {
  const { positionals: [command, ...args], values } = parseArgs({ allowPositionals: true, options: {
    port: { type: 'string', short: 'p' }, host: { type: 'string' }, engine: { type: 'string' },
    help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' }, json: { type: 'boolean' },
    standalone: { type: 'boolean' }, target: { type: 'string' }, debug: { type: 'boolean' },
    concurrency: { type: 'string' }, force: { type: 'boolean' }
  } })
  if (values.version) return console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version)
  if (values.help || !command || command === 'help') return console.log(help)
  const root = process.cwd()
  if (values.debug && command !== 'dev') throw new Error('Use --debug only with bless dev.')
  if ((values.standalone && command !== 'build') || (values.target !== undefined && !values.standalone))
    throw new Error('Use bless build --standalone [--target PLATFORM].')
  if (!['dev','build','export','start','explain'].includes(command)) throw new Error(`Unknown command "${command}". Run bless --help.`)
  if (values.concurrency !== undefined && command !== 'export') throw Error('Use --concurrency with bless export.')
  if (values.force && command !== 'export') throw Error('Use --force with bless export.')
  if (command === 'explain') {
    if (args.length !== 1) throw new Error('Provide a path. For example, bless explain /records/blue-hour')
    const { explain } = await import('../src/explain.mjs')
    return explain(root, args[0], values.json)
  }
  if (args.length || values.json) throw new Error(`Unexpected argument for bless ${command}. Run bless --help.`)
  process.env.NODE_ENV = command === 'dev' ? 'development' : 'production'
  if (command === 'export') {
    if (values.port || values.host || values.engine) throw new Error('Static export does not start a listener.')
    const { exportSite } = await import('../src/export.mjs')
    const { finishProcess } = await import('../src/shutdown.mjs')
    const { pages, endpoints, warnings } = await exportSite(root, { concurrency: values.concurrency, force: values.force }).finally(finishProcess)
    for (const warning of warnings) console.warn(warning)
    console.log(`✦ Bless · Exported ${pages} static ${pages === 1 ? 'page' : 'pages'} and ${endpoints} endpoints to dist/`)
    return
  }
  if (command === 'build') {
    if (values.standalone) {
      if (values.engine || values.host || values.port)
        throw new Error('A standalone build embeds its own server. Set --host and --port when running the executable. Use --target to select a platform.')
      const { buildStandalone } = await import('../src/standalone/package.mjs')
      return buildStandalone(root,values.target)
    }
    const { buildApp } = await import('../src/build.mjs')
    const { finishProcess } = await import('../src/shutdown.mjs')
    const result = await buildApp(root).finally(finishProcess)
    const count = result.manifest.routes.length
    const pages = result.manifest.prerendered?.length
    if (pages) console.log('  Prerendered ' + pages + ' public ' + (pages === 1 ? 'path' : 'paths'))
    console.log(`✦ Bless · ${count} ${count === 1 ? 'route' : 'routes'} · ${result.totalMs} ms\n  Bundle ${result.bundleMs} ms and type check ${result.typeMs} ms ran in parallel.\n  Ready in .bless/build · bless start`)
    return
  }
  const port = values.port ?? process.env.PORT
  const host = values.host ?? '127.0.0.1', engine = values.engine ?? 'blood'
  if (!['127.0.0.1','0.0.0.0'].includes(host)) throw new Error('Use --host 127.0.0.1, or 0.0.0.0 inside a container.')
  if (!['blood','node'].includes(engine)) throw new Error('Select --engine blood or --engine node.')
  const { serve } = await import('../src/serve.mjs')
  await serve({ root, dev: command === 'dev', port, host, engine, debug: values.debug,
    nativeReady: '✦ Bless · production · blood\n  http://' + host + ':@port@' })
}

main().catch(error => {
  console.error(`Bless · ${error.message}`)
  process.exitCode = 1
})
