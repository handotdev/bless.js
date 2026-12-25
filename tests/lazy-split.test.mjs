import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { compiler } from '../packages/blessjs/src/build.mjs'
import { splitPage } from '../packages/blessjs/src/split.mjs'
import { root } from './support.mjs'

test('default pages skip scope analysis and dev prepares for loader edits before ready', async t => {
  const require = createRequire(new URL('../packages/blessjs/src/split.mjs', import.meta.url))
  const traversal = require.resolve('@babel/traverse')
  mkdirSync(join(root, '.work'), { recursive: true })
  const dir = mkdtempSync(join(root, '.work/split-'))
  const dev = compiler(dir, join(dir, '.bless/dev'), true)
  t.after(async () => {
    await dev.dispose()
    rmSync(dir, { recursive: true, force: true })
  })
  mkdirSync(join(dir, 'app'))
  const page = 'export default function Page() { return <p>Hello</p> }'
  assert.deepEqual(splitPage(page), { code: page, exports: [], seconds: undefined })
  assert.equal(require.cache[traversal], undefined)
  function edit(source) {
    writeFileSync(join(dir, 'app/page.tsx'), source)
    return dev.run()
  }

  // If one parallel build fails, no partial graph may become visible.
  await assert.rejects(edit('import "./missing"; ' + page), /Could not resolve/)
  assert.equal(existsSync(join(dir, '.bless/dev/manifest.json')), false)
  const initial = await edit(page)
  assert.equal(initial.routes[0].loader, false)
  assert.ok(initial.assets.some(asset => asset.path === initial.boot))
  assert.ok(require.cache[traversal])
  await assert.rejects(edit('export default () => process.env.PRIVATE_SETTING'), /Server environment access/)

  const next = await edit('const read = () => process.env.PRIVATE_SETTING; export { read as load }; ' + page)
  assert.equal(next.routes[0].loader, true)
  for (const bytes of next.memory.browser.values()) assert.ok(!Buffer.from(bytes).includes('PRIVATE_SETTING'))
  await assert.rejects(edit('export * from "./other"; ' + page), /cannot use export \*/)
  assert.equal((await edit(page)).routes[0].loader, false)
  await assert.rejects(edit('export default () => import.meta.env.PRIVATE_SETTING'), /Server environment access/)
})
