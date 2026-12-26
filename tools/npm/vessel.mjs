#!/usr/bin/env node
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { parseArgs } from 'node:util'
import { clean, elapsed, err, out } from './terminal.mjs'

const started = performance.now()
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)))
const root = process.cwd()
const onDemand = existsSync(new URL('./runtimes.json', import.meta.url))
const routes = count => count + (count === 1 ? ' route' : ' routes')
const commands = {
  ...(onDemand && {runtime: 'Prepare and verify a standalone runtime'}),
  dev: 'Start development with React refresh',
  build: 'Type-check and build for Node.js in .vessel/build',
  export: 'Prerender public pages into dist/',
  start: 'Serve a production build',
  explain: 'Inspect a route and its last local request'
}
const labels = { runtime:'Standalone runtime', dev: 'Development', build: 'Production build', export: 'Static export', start: 'Production', explain: 'Route inspection' }
let heading = false

function header(label, ...details) {
  if (!out.interactive) return
  out.header(version, [basename(root), label, ...details])
  heading = true
}

function help(command) {
  out.header(version, [labels[command] ?? 'React framework'])
  if (!out.interactive) out.write('')
  const items = [
    ['vessel dev', commands.dev],
    ['vessel build', commands.build],
    ['vessel export', commands.export],
    ['vessel build --standalone', 'Executable in dist/ with limited Node APIs'],
    ...(onDemand ? [['vessel runtime', commands.runtime]] : []),
    ['vessel start', commands.start],
    ['vessel explain /path', commands.explain]
  ]
  out.group(command ? 'Usage' : 'Commands', command ? items.filter(([cmd]) => cmd.startsWith('vessel ' + command)) : items)
  if (!command || command === 'dev' || command === 'start') {
    out.group('Server', [
      ['-p, --port <port>', 'Override PORT. Use 0 for an OS-assigned port.'],
      ['PORT', 'Set a fixed port through the environment.'],
      ['Default', 'Try 3000, then 3001, 3002 and so on until free.'],
      ['--host <address>', '127.0.0.1 or 0.0.0.0'],
      ['--engine <name>', 'blood (default) or node. Both run app code in Node.js.'],
      ...(command !== 'start' ? [
        ['--no-open', 'Skip the browser on dev startup'],
        ['--debug', 'Show dev exceptions locally. May contain secrets.']
      ] : [])
    ])
  }
  if (!command || command === 'build' || command === 'runtime') out.group('Standalone', [
    ['--target <platform>', 'darwin-arm64, linux-arm64 or linux-x64'],
    ...(onDemand ? [['--offline', 'Use prepared or locally cached runtimes only']] : [])
  ])
  if (command === 'export') out.group('Export', [
    ['--concurrency <n>', 'Render 1 to 16 paths at a time per route (default 1)'],
    ['--force', 'Replace dist/ even if its files have changed']
  ])
  if (!command || command === 'explain') out.group('Inspection', [['--json', 'Print machine-readable route data']])
  if (!command) out.group('General', [['-h, --help', 'Show command help'], ['-v, --version', 'Print the installed version']])
  out.write('  ' + out.muted('https://vesseljs.com/' + ({ explain: 'debugging', build: 'deployment', start: 'deployment' }[command] ?? 'start')) + '\n')
}

function openBrowser(url) {
  const { BROWSER, SSH_CONNECTION, SSH_CLIENT, SSH_TTY, DISPLAY, WAYLAND_DISPLAY } = process.env
  if (!process.stdout.isTTY || process.env.CI || SSH_CONNECTION || SSH_CLIENT || SSH_TTY || BROWSER === 'none') return
  const platform = process.platform
  if (platform !== 'darwin' && platform !== 'win32' && !DISPLAY && !WAYLAND_DISPLAY) return
  const [command, ...args] = platform === 'win32' ? ['rundll32.exe', 'url.dll,FileProtocolHandler', url]
    : [platform === 'darwin' ? 'open' : 'xdg-open', url]
  const fallback = () => err.write('  Could not open your browser. Visit ' + url)
  try {
    const child = spawn(command, args, { stdio: 'ignore', detached: true, windowsHide: true })
    child.once('error', fallback)
    child.once('exit', code => { if (code !== 0) fallback() })
    child.unref()
  } catch {
    fallback()
  }
}

function readyMessage(dev, engine, host, port) {
  const url = 'http://127.0.0.1:' + port
  const binding = host === '0.0.0.0' ? host + ':' + port : ''
  if (out.interactive) {
    const rows = out.rows([['Local', out.bold(url)], ...(binding ? [['Listening', binding]] : [])])
    const timing = port === '@port@' ? '' : out.muted(' in ' + elapsed(performance.now() - started))
    return rows + '\n\n  ' + out.rose('✓') + ' ' + out.bold('Ready') + timing + '\n  ' + out.muted('Ctrl+C to stop') + '\n'
  }
  return '✦ Vessel · ' + (dev ? 'dev' : 'production') + ' · ' + engine + '\n  ' + url +
    (binding ? ' (listening on ' + binding + ')' : '')
}

async function server(dev, values) {
  const port = values.port ?? process.env.PORT
  const host = values.host ?? '127.0.0.1', engine = values.engine ?? 'blood'
  if (!['127.0.0.1','0.0.0.0'].includes(host)) throw Error('Use --host 127.0.0.1, or 0.0.0.0 inside a container.')
  if (!['blood','node'].includes(engine)) throw Error('Select --engine blood or --engine node.')
  header(dev ? labels.dev : labels.start, engine === 'blood' ? 'Blood' : 'Node.js')
  const { serve } = await import('../src/serve.mjs')
  const bound = await serve({ root, dev, port, host, engine, debug: values.debug, noOpen: values['no-open'],
    nativeReady: readyMessage(dev, engine, host, '@port@') })
  if (!bound) return // Interrupted before the server became ready.
  out.write(readyMessage(dev, engine, host, bound))
  if (dev && !values['no-open']) openBrowser('http://127.0.0.1:' + bound)
}

function routeSummary({ routes, assets }) {
  // Use the same initial JS set as explain. Shared chunks count once per
  // page, so summing the rows would overstate the size of the whole app.
  const sizes = new Map(assets.map(asset => [asset.path, asset.gzip]))
  const pages = routes.slice(0, 8).map(route => {
    const bytes = route.js?.reduce((total, path) => total + sizes.get(path), 0)
    const size = route.kind === 'api' ? 'API' : Number.isFinite(bytes) ? (bytes / 1024).toFixed(1) + ' KiB' : '-'
    return [clean(route.special ? route.file : route.pattern), size]
  })
  const pad = Math.min(48, out.width() - 18, Math.max(16, ...pages.map(([path]) => path.length + 4)))
  if (pad < 8 || !pages.length) return
  out.write('\n  ' + out.muted('Route'.padEnd(pad) + 'JS (gzip)'))
  for (const [path, size] of pages) {
    const label = path.length > pad - 2 ? path.slice(0, pad - 3) + '…' : path
    out.write('  ' + label.padEnd(pad) + out.muted(size.padStart(9)))
  }
  if (routes.length > pages.length) out.write('  ' + out.muted('+ ' + (routes.length - pages.length) + ' more'))
}

async function build(values) {
  if (values.engine !== undefined || values.host !== undefined || values.port !== undefined)
    throw Error(values.standalone
      ? 'A standalone build embeds its own server. Set --host and --port when running the executable.'
      : 'Both HTTP listeners use the same build. Set --engine, --host or --port with vessel start.')
  header(values.standalone ? 'Standalone build' : labels.build)
  if (values.standalone) {
    const { buildStandalone } = await import('../src/standalone/package.mjs')
    const result = await buildStandalone(root, values.target, { offline: values.offline })
    if (!out.interactive) return
    out.success('Built ' + routes(result.routes), result.totalMs)
    out.write('\n' + out.rows([
      ['Target', result.target + '  ·  Blood ' + result.blood + ' + ' + result.js],
      ['Output', result.output + '  ·  ' + (result.bytes / 1048576).toFixed(1) + ' MiB'],
      ['Report', '.vessel/build/standalone.json']
    ]))
    if (result.dataHint) out.write('\n  ' + clean(result.dataHint))
    out.write('\n  ' + out.rose('./' + result.output + ' --host 127.0.0.1 --port 3000') + '\n')
    return
  }
  const { buildApp } = await import('../src/build.mjs')
  const { finishProcess } = await import('../src/shutdown.mjs')
  const { manifest, totalMs, bundleMs, typeMs } = await buildApp(root).finally(finishProcess)
  const count = routes(manifest.routes.length)
  const pages = manifest.prerendered?.length
  if (pages) out.write('  Prerendered ' + pages + ' public ' + (pages === 1 ? 'path' : 'paths'))
  if (!out.interactive) {
    console.log(`✦ Vessel · ${count} · ${totalMs} ms\n  Bundle ${bundleMs} ms and type check ${typeMs} ms ran in parallel.\n  Ready in .vessel/build · vessel start`)
    return
  }
  out.success('Built ' + count, totalMs)
  routeSummary(manifest)
  out.write('\n' + out.rows([
    ['Bundle', elapsed(bundleMs)],
    ['Types', elapsed(typeMs)],
    ['Output', '.vessel/build']
  ]))
  out.write('\n  ' + out.muted('Preview locally') + '  ' + out.rose('npm start') + '\n')
}

async function inspect(path, json) {
  const { describe, explain, formatExplanation } = await import('../src/explain.mjs')
  if (json || !out.interactive) return explain(root, path, json)
  const result = describe(root, path)
  const { route, mode, id } = result.build
  header(labels.explain)
  out.write('  ' + out.bold(clean(route)) + '  ' + out.muted(clean(mode) + ' · ' + id.slice(0, 8)))
  // Keep the SDK report's measurements and qualifications intact.
  for (const line of formatExplanation(result).split('\n').slice(1)) {
    const text = clean(line)
    out.write(text.replace(/^[A-Z][A-Z ]*[A-Z]/, title => '  ' + out.rose(title)))
  }
  out.write('')
}

async function main() {
  const { positionals: [command, ...args], values } = parseArgs({ allowPositionals: true, options: {
    port: { type: 'string', short: 'p' }, host: { type: 'string' }, engine: { type: 'string' },
    help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' }, json: { type: 'boolean' },
    ...(onDemand && {offline: { type:'boolean' }}),
    standalone: { type: 'boolean' }, target: { type: 'string' }, 'no-open': { type: 'boolean' }, debug: { type: 'boolean' },
    concurrency: { type: 'string' }, force: { type: 'boolean' }
  } })
  if (values.version) return console.log(version)
  if (!command || command === 'help') return help()
  if (!Object.hasOwn(commands, command)) throw Error(`Unknown command "${command}". Run vessel --help.`)
  if (values.help) return help(command)
  if (command === 'runtime') {
    if (args.length || Object.keys(values).some(key => !['target','offline'].includes(key)))
      throw Error('Use vessel runtime [--target PLATFORM] [--offline].')
    header(labels.runtime)
    const { runtime } = await import('../src/standalone/runtime.mjs')
    const { descriptor } = await runtime(root, values.target, { offline: values.offline })
    const label = 'Verified ' + descriptor.target + ' runtime ' + descriptor.version
    if (out.interactive) out.success(label, performance.now() - started)
    else console.log('✦ Vessel · ' + label)
    return
  }
  if ((values.standalone && command !== 'build') || ((values.target !== undefined || values.offline) && !values.standalone))
    throw Error('Use vessel build --standalone [--target PLATFORM].')
  if (values['no-open'] && command !== 'dev') throw Error('Use --no-open with vessel dev.')
  if (values.concurrency !== undefined && command !== 'export') throw Error('Use --concurrency with vessel export.')
  if (values.force && command !== 'export') throw Error('Use --force with vessel export.')
  if (values.debug && command !== 'dev') throw Error('Use --debug only with vessel dev.')
  if (command === 'explain') {
    if (args.length !== 1) throw Error('Provide a path. For example, vessel explain /records/blue-hour')
    return inspect(args[0], values.json)
  }
  if (args.length || values.json) throw Error(`Unexpected argument for vessel ${command}. Run vessel --help.`)
  process.env.NODE_ENV = command === 'dev' ? 'development' : 'production'
  if (command === 'build') return build(values)
  if (command === 'export') {
    if (values.port || values.host || values.engine) throw Error('Static export does not start a listener.')
    header(labels.export)
    const { exportSite } = await import('../src/export.mjs')
    const { finishProcess } = await import('../src/shutdown.mjs')
    const { pages, endpoints, warnings, totalMs } = await exportSite(root, { concurrency: values.concurrency, force: values.force }).finally(finishProcess)
    for (const warning of warnings) err.write(clean(warning))
    const files = endpoints ? ' and ' + endpoints + (endpoints === 1 ? ' endpoint' : ' endpoints') : ''
    const summary = 'Exported ' + pages + (pages === 1 ? ' static page' : ' static pages') + files + ' to dist/'
    if (out.interactive) out.success(summary, totalMs)
    else console.log('✦ Vessel · ' + summary)
    return
  }
  return server(command === 'dev', values)
}

main().catch(error => {
  if (!err.interactive) console.error('Vessel · ' + error.message)
  else {
    if (!heading) err.header(version, [basename(root)])
    err.error(error.message)
    err.write('')
  }
  process.exitCode = 1
})
