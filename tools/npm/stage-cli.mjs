// Only touch unpacked staging directories. The recorded SDK and its audited
// inputs are immutable. Fail packing if a future SDK moves these events.
import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { json, print, replace, text } from '../../standalone/vessel/shared.mjs'
import { stageNative } from './stage-native.mjs'
import { stageFramework } from './stage-framework.mjs'

function entrypoint(source, dest) {
  copyFileSync(join(import.meta.dirname, source), dest)
  chmodSync(dest, 0o755)
  copyFileSync(join(import.meta.dirname, 'terminal.mjs'), join(dirname(dest), 'terminal.mjs'))
}

export function stageInstaller(dest) {
  entrypoint('create.mjs', dest)
}

export function stageCli(sdk, { live = false } = {}) {
  stageFramework(sdk)
  entrypoint('vessel.mjs', join(sdk, 'bin/vessel.mjs'))
  const serve = join(sdk, 'src/serve.mjs')
  // Only reached after the active listener has resolved the port, pending
  // interrupts have drained and the active build has been committed.
  writeFileSync(serve, replace(text(serve),
    /^    console\.log\(`✦ Vessel · .*http:\/\/\$\{host\}:\$\{port\}`\)$/m, '    return port'))

  const dev = join(sdk, 'src/dev.mjs')
  let source = replace(text(dev),
    "changes.notify(next.id, [], inspect ? undefined : next)\n          console.log(`  Updated in ${Math.round(performance.now() - start)} ms`)",
    "const recovered = !!changes.error\n          changes.notify(next.id, [], inspect ? undefined : next)\n          updated(Math.round(performance.now() - start), recovered)")
  source = replace(source, 'console.error(`  ${message}`)',
    "if (err.interactive) err.error(message, 'Build failed')\n        else console.error(`  ${message}`)")
  writeFileSync(dev, "import { updated, err } from '../bin/terminal.mjs'\n" + source)

  // The current standalone SDK already has the terminal and routing hooks.
  if (live) return
  const standalone = join(sdk, 'src/standalone/package.mjs')
  const report = '    const count = result.routes === 1'
  const contents = 'function contents(dir, manifest, app, info, nativeLicenses) {'
  const native = stageNative(sdk)
  const sourceWithPin = replace(text(standalone), 'descriptor.version !== version',
    'descriptor.version !== ' + JSON.stringify(native.version))
  const host = replace(sourceWithPin, contents, contents + '\n  checkStandaloneRoutes(manifest)')
  writeFileSync(standalone, "import { checkStandaloneRoutes } from '../routes.mjs'\nimport { out as terminal } from '../../bin/terminal.mjs'\n" +
    replace(host, report, '    if (terminal.interactive) return { ...result, dataHint }\n' + report))
}

// The checkout installer pins a file dependency rather than a registry URL.
export function stageLocalCli(tmp) {
  const runtime = join(tmp, 'package/runtime')
  const archive = join(runtime, 'vesseljs.tgz')
  const stage = join(tmp, 'sdk')
  mkdirSync(stage)
  execFileSync('tar', ['-xzf', archive, '-C', stage])
  const sdk = join(stage, 'package')
  stageCli(sdk)
  const [packed] = JSON.parse(execFileSync('npm', ['pack', '--offline', '--ignore-scripts', '--json',
    '--cache', join(stage, 'npm-cache'), '--pack-destination', stage], { cwd: sdk, encoding: 'utf8' }))
  renameSync(join(stage, packed.filename), archive)
  const file = join(runtime, 'starter-lock.json')
  const lock = json(file)
  lock.packages['node_modules/vesseljs'].integrity = packed.integrity
  writeFileSync(file, print(lock))
}
