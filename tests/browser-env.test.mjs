import test from 'node:test'
import assert from 'node:assert/strict'
import { dirname, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { buildApp, compiler } from '../packages/blessjs/src/build.mjs'
import { checkBrowserGlobals } from '../packages/blessjs/src/split.mjs'
import { root, json, text } from './support.mjs'

test('only direct build mode reads are available in the browser', () => {
  for (const expression of ['import.meta.env', 'import.meta.env.VESSEL_PRIVATE_FIXTURE',
    'import.meta.env[setting]', 'import.meta.env?.NODE_ENV', 'process.env.MODE']) {
    assert.throws(() => checkBrowserGlobals('const value = ' + expression, 'app/settings.ts'), error => {
      assert.match(error.message, /app\/settings\.ts:1:\d+.*load\(\).*import\.meta\.env\.MODE/)
      assert.doesNotMatch(error.message, /VESSEL_PRIVATE_FIXTURE/)
      return true
    })
  }
})

for (const dev of [true, false]) {
  const mode = dev ? 'development' : 'production'
  test(mode + ' replaces build flags identically in browser and server modules', async t => {
    const work = join(root, '.work')
    mkdirSync(work, { recursive:true })
    const dir = mkdtempSync(join(work, 'browser-mode-'))
    const out = join(dir, '.bless', dev ? 'dev' : 'build')
    function put(file, value) {
      mkdirSync(dirname(file), { recursive:true })
      writeFileSync(file, value)
    }
    const compile = dev && compiler(dir, out, true)
    t.after(async () => {
      if (dev) await compile.dispose()
      rmSync(dir, { recursive:true, force:true })
    })
    const tsconfig = json(join(root, 'tests/fixture/tsconfig.json'))
    tsconfig.compilerOptions.types.push('blessjs')
    put(join(dir, 'tsconfig.json'), JSON.stringify(tsconfig))
    put(join(dir, 'package.json'), '{"type":"module"}')
    put(join(dir, 'lib/mode.ts'), `
      export const flags: [string, boolean, boolean, string | undefined] = [
        import.meta.env.MODE, import.meta.env?.DEV, import.meta.env["PROD"], process.env.NODE_ENV
      ]
    `)
    put(join(dir, 'app/page.tsx'), `
      import { flags } from '../lib/mode'
      export function load() { return Boolean(process.env.VESSEL_PRIVATE_FIXTURE) }
      export default function Page() { return flags }
    `)
    const build = dev ? await compile.run() : (await buildApp(dir)).manifest
    const route = build.routes[0]
    if (dev) {
      build.memory.prepare(route.server)
      for (const [name, body] of build.memory.browser) put(join(out, name), body)
    }
    const entry = build.assets.find(a => a.path === route.browser.modules[0]).file
    const client = await import(pathToFileURL(join(out, entry)))
    const server = await import(pathToFileURL(join(out, route.server[0])))
    assert.deepEqual(client.default(), [mode, dev, !dev, mode])
    assert.deepEqual(server.default(), client.default())
    assert.equal(typeof server.load, 'function')
    assert.equal(client.load, undefined)
    assert.doesNotMatch(text(join(out, entry)), /VESSEL_PRIVATE_FIXTURE|import\.meta\.env/)
  })
}
