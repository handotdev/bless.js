import assert from 'node:assert/strict'
import test from 'node:test'
import { browserLocation, devFailure } from '../packages/blessjs/src/dev-diagnostics.mjs'
import { problem } from '../packages/blessjs/src/responses.mjs'

const log = (error, debug = false) =>
  devFailure(error, 'app/page.tsx', 'load()', () => 'lib/catalog.server.ts:7:12', debug).terminal

test('browser frames resolve only to local client scripts and valid generated positions', () => {
  function locator(file, known = true) {
    const source = { version: 3, sources: ['../../' + file], names: [], mappings: 'AAAA' }
    const maps = new Map([['client/chunk.js.map', JSON.stringify(source)]])
    const scripts = new Map([['client/chunk.js', 'f()\n']])
    return browserLocation('/project', '/project/dev', maps, known ? { [file]: {} } : {}, scripts)
  }
  const resolve = locator('app/[id]/page.tsx')
  assert.deepEqual(resolve('chunk.js:1:1'), { file: 'app/[id]/page.tsx', line: 1, column: 1, lines: { 1: 1 } })
  assert.deepEqual(locator('lib/button.tsx')('chunk.js:1:2'), { file: 'lib/button.tsx', line: 1, column: 1, lines: { 1: 1 } })
  for (const bad of ['chunk.js:1:4', 'chunk.js:2:1', 'chunk.js:1:0', 'chunk.js:0:1', '../chunk.js:1:1',
    'file:///chunk.js:1:1', 'chunk.mjs:1:1', 'unknown.js:1:1', 'chunk.js:1:1:1'])
    assert.equal(resolve(bad), undefined, bad)
  for (const file of ['lib/token.server.ts', 'app/api/route.ts', 'server/token.js', '../outside.js',
    'app/node_modules/private.js', 'node_modules/private.js', 'lib/\u202ehidden.ts', '.private.js', 'secret.txt'])
    assert.equal(locator(file)('chunk.js:1:1'), undefined, file)
  assert.equal(locator('app/page.tsx', false)('chunk.js:1:1'), undefined)
})

test('dev failures identify the app frame and known network cause without private data', () => {
  const cause = Object.assign(new Error('private service'), { code: 'ECONNREFUSED' })
  const error = new TypeError('private request', { cause })
  const message = log(error)
  assert.match(message, /load\(\) failed in app\/page\.tsx/)
  assert.match(message, /lib\/catalog\.server\.ts:7:12/)
  assert.match(message, /ECONNREFUSED.*service/)
  assert.doesNotMatch(message, /private|file:\/\//)
  error.name = error.code = 'private marker'
  delete error.cause
  assert.doesNotMatch(log(error), /private/)
  assert.match(log(error), /TypeError.*--debug/)
  assert.doesNotMatch(log('private thrown value'), /private/)
  const local = devFailure(new Error('unreported'), 'app/page.tsx', 'load()', () => 'app/page.tsx:4:7').terminal
  assert.equal(local.match(/app\/page\.tsx/g).length, 1)
  assert.match(local, /app\/page\.tsx:4:7/)
})

test('debug messages stay bounded to one line without terminal controls or stack frames', () => {
  const message = log(new Error('\x1b[91mOffline\x1b[0m\u202e\nhidden\nat file:///private:4:5'), true)
  assert.match(message, /Offline/)
  assert.doesNotMatch(message, /\x1b|\u202e|hidden|private|--debug/)
  assert.ok(log(new Error('x'.repeat(5000)), true).length < 400)
  assert.equal(log({ get stack() { throw new Error('bad getter') } }, true), undefined)
})

test('browser issues use safe advice and only include coordinates for the route itself', () => {
  const cause = Object.assign(new Error('private service'), { code: 'ECONNREFUSED' })
  const error = new TypeError('private message', { cause })
  error.name = error.code = 'private marker'
  const report = (debug, frame) => devFailure(error, 'app/page.tsx', 'load()', () => frame, debug)
  const { issue, terminal } = report(true, 'lib/private.server.ts:2:9')
  assert.match(terminal, /private message/)
  assert.deepEqual(issue, report(false, 'lib/private.server.ts:2:9').issue)
  assert.match(issue.message, /load\(\) failed/)
  assert.match(issue.hint, /Connection refused/)
  assert.equal(issue.code, 'ECONNREFUSED')
  assert.equal(issue.file, 'app/page.tsx')
  assert.equal(issue.line, undefined)
  assert.doesNotMatch(JSON.stringify(issue), /private|--debug|file:\/\//)
  delete error.cause
  const local = report(true, 'app/page.tsx:4:7').issue
  assert.match(local.hint, /Check the data source/)
  assert.deepEqual(local, {
    kind: 'server', title: 'Loader error', message: issue.message,
    file: 'app/page.tsx', line: 4, column: 7, hint: local.hint, code: 'TypeError'
  })
})

test('plain problem documents bootstrap the overlay without exposing unescaped script data', () => {
  const issues = [{ kind: 'build', title: 'Build failed', message: '</script><script>bad()</script>', hint: 'Check the import.' }]
  function reply(accept, edit) {
    let body
    const res = { getHeader() {}, setHeader() {}, hasHeader() {}, end(bytes) { body = bytes.toString() } }
    problem({ method: 'GET', headers: { accept } }, res, 500, 'Check the import.', edit, { boot: '/_bless/boot.js', issues })
    return body
  }
  const html = reply('text/html', 'abc')
  assert.match(html, /<p>Check the import\.<\/p>/)
  assert.match(html, /<script type="module" src="\/_bless\/boot.js">/)
  assert.doesNotMatch(html, /<script>bad/)
  const embedded = html.match(/<script id="__bless" type="application\/json">(.*?)<\/script>/)[1]
  assert.deepEqual(JSON.parse(embedded), { static: true, edit: 'abc', issues })
  const navigation = JSON.parse(reply('application/vnd.bless+json', 'abc'))
  assert.deepEqual(navigation.issues, issues)
  assert.equal(navigation.error.detail, 'Check the import.')
  assert.doesNotMatch(reply('text/html'), /__bless|boot\.js/)
  assert.deepEqual(JSON.parse(reply('application/vnd.bless+json')), { error: navigation.error })
})
