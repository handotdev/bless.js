import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse } from '@babel/parser'
import { text } from '../../standalone/vessel/shared.mjs'

// Generate both bootstraps from one pinned client. The final conditional
// contains only the old dev poll. Isolating the new watcher means dev-only
// edits never change minifier choices or production cache keys.
export function stageDev(sdk) {
  const src = join(sdk, 'src')
  const code = text(join(src, 'client.mjs'))
  const last = parse(code, {sourceType:'module'}).program.body.at(-1)
  assert.equal(last.type, 'IfStatement')
  assert.equal(last.test.name, '__BLESS_DEV__')
  assert(!last.alternate)
  const [fn, call, ...rest] = last.consequent.body
  assert.equal(fn.id.name, 'watch')
  assert.equal(call.expression.argument.callee.name, 'watch')
  assert.equal(rest.length,0)
  const client = code.slice(0,last.start) + "import { watch } from './dev-watch.mjs'\n" +
    "void watch(initial, () => shown, readIndex, navigate)\n"
  writeFileSync(join(src,'client.dev.mjs'),client,{flag:'wx'})
}
