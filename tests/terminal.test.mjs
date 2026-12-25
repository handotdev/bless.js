import assert from 'node:assert/strict'
import test from 'node:test'
import { stripVTControlCharacters } from 'node:util'
import { clean, elapsed, terminal } from '../tools/npm/terminal.mjs'

function capture({ env = {}, columns = 80, depth = 24, isTTY = true } = {}) {
  let result = ''
  const ui = terminal({ isTTY, columns, getColorDepth: () => depth, write: text => { result += text } }, env)
  ui.header('0.2.0-alpha.2', ['my-app', 'Development', 'Blood'])
  ui.write(ui.rows([['Local', ui.bold('http://127.0.0.1:3000')]]))
  ui.success('Ready', 123)
  return result
}

test('the mark adapts to true color, indexed color and basic terminals', () => {
  const primary = capture()
  assert.match(primary, /\x1b\[38;2;255;100;121m/)
  assert.match(capture({ depth: 8 }), /\x1b\[38;5;204m/)
  assert.match(capture({ depth: 4 }), /\x1b\[91m/)
  const plain = stripVTControlCharacters(primary)
  assert.equal(plain, capture({ env: { NO_COLOR: '1' } }))
  assert.match(plain, /Vessel  0.2.0-alpha.2/)
  assert.match(plain, /my-app  ·  Development  ·  Blood/)
  assert.match(plain, /Ready in 123 ms/)
})

test('the two-tone mark is centered and leaves a clear line before the URL', () => {
  const plain = capture({ env: { NO_COLOR: '1' } })
  assert.deepEqual(plain.split('\n').slice(0, 6), [
    '',
    '  ▜█▖  ▗█▛  Vessel  0.2.0-alpha.2',
    '   ▜█▙▟█▛   my-app  ·  Development  ·  Blood',
    '    ▝██▘',
    '',
    '  Local  http://127.0.0.1:3000'
  ])
  for (const depth of [24, 8, 4]) assert.equal(stripVTControlCharacters(capture({ depth })), plain)
  assert.match(capture({ columns: 44 }), /✦/)
  assert.match(capture({ columns: 45 }), /▜█▖/)
})

test('logs stay plain even when a runner sets FORCE_COLOR', () => {
  for (const options of [{ isTTY: false, env: { FORCE_COLOR: '3' } }, { env: { CI: '1' } }, { env: { TERM: 'dumb' } }]) {
    const log = capture(options)
    assert.doesNotMatch(log, /[\x1b▟█▙]/)
    assert.match(log, /http:\/\/127\.0\.0\.1:3000/)
  }
})

test('compact headers keep the actionable URL on one line', () => {
  const copy = stripVTControlCharacters(capture({ columns: 32 }))
  assert.match(copy, /✦ Vessel/)
  assert.match(copy, /Development · Blood/)
  for (const line of copy.split('\n')) assert.ok(line.length <= 32, line)
  assert.equal(elapsed(1304), '1.30 s')
})

test('user-provided labels cannot move the cursor or change the window title', () => {
  assert.equal(clean('app\x1b[2J\r\n\x1b]0;title\x07'), 'app')
})
