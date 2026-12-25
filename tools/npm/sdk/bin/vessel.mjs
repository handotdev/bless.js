#!/usr/bin/env node
import { parseArgs } from 'node:util'
import { readFileSync } from 'node:fs'

const help = `✦ Vessel · React framework, built with Blood

  vessel dev                       Edit a local app with React refresh
  vessel build                     Check types and build for production
  vessel build --standalone        Package an executable in dist/ (optional --target darwin-arm64|linux-arm64|linux-x64)
  vessel runtime [--target TARGET] Prepare and verify a standalone runtime
  vessel start                     Serve a completed build
  vessel explain /path [--json]    Inspect a build and its last local trace

  dev and start accept --port 3000, --host 127.0.0.1 and --engine blood|node.
  Use --offline with runtime or build --standalone to require local inputs.
  Blood is the default. Use --engine node to select the direct Node adapter.`

async function main() {
  const { positionals: [command, ...args], values } = parseArgs({ allowPositionals: true, options: {
    port: { type: 'string', short: 'p' }, host: { type: 'string' }, engine: { type: 'string' },
    help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' }, json: { type: 'boolean' },
    standalone: { type: 'boolean' }, target: { type: 'string' }, offline: { type: 'boolean' }
  } })
  if (values.version) return console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url))).version)
  if (values.help || !command || command === 'help') return console.log(help)
  const root = process.cwd()
  if (command === 'runtime') {
    if (args.length || Object.keys(values).some(key => !['target', 'offline'].includes(key)))
      throw Error('Use vessel runtime [--target PLATFORM] [--offline].')
    const { runtime } = await import('../src/standalone/runtime.mjs')
    const { descriptor } = await runtime(root, values.target, { offline: values.offline })
    console.log('Vessel · Verified ' + descriptor.target + ' standalone runtime ' + descriptor.version)
    return
  }
  if ((values.standalone && command !== 'build') || ((values.target !== undefined || values.offline) && !values.standalone))
    throw new Error('Use vessel build --standalone [--target PLATFORM].')
  if (!['dev','build','start','explain'].includes(command)) throw new Error(`Unknown command "${command}". Run vessel --help.`)
  if (command === 'explain') {
    if (args.length !== 1) throw new Error('Provide a path. For example, vessel explain /records/blue-hour')
    const { explain } = await import('../src/explain.mjs')
    return explain(root, args[0], values.json)
  }
  if (args.length || values.json) throw new Error(`Unexpected argument for vessel ${command}. Run vessel --help.`)
  process.env.NODE_ENV = command === 'dev' ? 'development' : 'production'
  if (command === 'build') {
    if (values.standalone) {
      if (values.engine || values.host || values.port)
        throw new Error('A standalone build embeds its own server. Set --host and --port when running the executable. Use --target to select a platform.')
      const { buildStandalone } = await import('../src/standalone/package.mjs')
      return buildStandalone(root,values.target, { offline: values.offline })
    }
    const { buildApp } = await import('../src/build.mjs')
    const result = await buildApp(root)
    const count = result.manifest.routes.length
    console.log(`✦ Vessel · ${count} ${count === 1 ? 'route' : 'routes'} · ${result.totalMs} ms\n  Bundle ${result.bundleMs} ms and type check ${result.typeMs} ms ran in parallel.\n  Ready in .vessel/build · vessel start`)
    return
  }
  const port = Number(values.port ?? 3000), host = values.host ?? '127.0.0.1', engine = values.engine ?? 'blood'
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Use a port from 0 to 65535.')
  if (!['127.0.0.1','0.0.0.0'].includes(host)) throw new Error('Use --host 127.0.0.1, or 0.0.0.0 inside a container.')
  if (!['blood','node'].includes(engine)) throw new Error('Select --engine blood or --engine node.')
  const { serve } = await import('../src/serve.mjs')
  await serve({ root, dev: command === 'dev', port, host, engine })
}

main().catch(error => {
  console.error(`Vessel · ${error.message}`)
  process.exitCode = 1
})
