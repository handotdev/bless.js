import assert from 'node:assert/strict'
import test from 'node:test'
import { contributorIndex } from '../packages/blessjs/src/footprint.mjs'

const ui = 'node_modules/@shop/ui/index.js'
const card = 'node_modules/@shop/ui/card.js'
const price = 'node_modules/@shop/ui/node_modules/price/index.js'
const react = 'node_modules/react/index.js'
const page = 'app/page.tsx'
const other = 'app/shop/page.tsx'
const view = 'lib/view.tsx'
const imports = (...paths) => ({ imports: paths.map(path => ({ path })) })

test('chunk totals are shared within one graph while contributor paths stay route-specific', () => {
  let reads = 0
  const meta = {
    outputs: {
      common: { get inputs() {
        reads++
        return {
          [ui]: { bytesInOutput: 12 }, [card]: { bytesInOutput: 30 }, [price]: { bytesInOutput: 20 },
          [react]: { bytesInOutput: 55 }, [view]: { bytesInOutput: 0 }
        }
      } },
      extra: { inputs: { [card]: { bytesInOutput: 10 }, [view]: { bytesInOutput: 20 } } }
    },
    inputs: {
      [page]: imports(view, react), [view]: imports(ui), [ui]: imports(card), [card]: imports(ui, price),
      [other]: { imports: [{ path: price, external: true }, { path: card, kind: 'dynamic-import' }, { path: ui }] }
    }
  }
  const describe = contributorIndex(meta)
  assert.deepEqual(describe(['common', 'extra'], [page]), [
    { file: '@shop/ui', bytes: 52, chain: [page, view, '@shop/ui'] },
    { file: 'price', bytes: 20, chain: [page, view, '@shop/ui', 'price'] },
    { file: view, bytes: 20, chain: [page, view] }
  ])
  assert.deepEqual(describe(['common'], [page, other]), [
    { file: '@shop/ui', bytes: 42, chain: [other, '@shop/ui'] },
    { file: 'price', bytes: 20, chain: [other, '@shop/ui', 'price'] }
  ])
  assert.deepEqual(describe(['common'], ['unrelated.ts']), [
    { file: '@shop/ui', bytes: 42, chain: [] }, { file: 'price', bytes: 20, chain: [] }
  ])
  assert.equal(reads, 1)
  const next = contributorIndex({ ...meta, outputs: { common: { inputs: { [ui]: { bytesInOutput: 8 } } } } })
  assert.deepEqual(next(['common'], [other]), [{ file: '@shop/ui', bytes: 8, chain: [other, '@shop/ui'] }])
})
