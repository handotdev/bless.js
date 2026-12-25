import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { compiler } from '../packages/blessjs/src/build.mjs'
import { buildHint, buildIssues, recoverableBuild } from '../packages/blessjs/src/dev-issues.mjs'
import { root } from './support.mjs'

const page = 'app/hello/[name]/page.tsx'
const known = new Set([page])

test('build issues report multiple locations and keep old dev tabs working without exposing imports', () => {
  const location = { file: page, line: 1, column: 15, lineText: 'import Marker from "private"' }
  const errors = [
    { location, text: 'Could not resolve "private"', notes: [{ text: '/private/path' }] },
    { location: { ...location, line: 3 }, text: 'Server-only dependency reached browser code. lib/private.server.ts' }
  ]
  const issues = buildIssues(new Error('private compiler text', { cause: { errors } }), known)
  assert.equal(issues.length, 2)
  assert.equal(issues[0].code, 'IMPORT_NOT_FOUND')
  assert.equal(buildHint(issues[0]), 'Build failed in ' + page + ':1:16. Check the import path or install the missing dependency. Save to retry.')
  assert.equal(issues[1].line, 3)
  assert.equal(issues[1].code, 'SERVER_ONLY_IMPORT')
  assert.match(issues[1].hint, /^Move server-only code into load\(\)/)
  assert.doesNotMatch(JSON.stringify(issues), /private|Marker/)
})

test('failed form exports and browser references get actionable, private suggestions', () => {
  const errors = [
    {text:'app/page.tsx:4 A browser expression uses a server export. Private identifier'},
    {text:'app/page.tsx:5 Declare export async function action(context) or export const action = ... with a function.'}
  ]
  const [binding, declaration] = buildIssues({errors},known)
  assert.equal(binding.code,'SERVER_ONLY_BINDING')
  assert.match(binding.hint,/method="post".*actionData/)
  assert.equal(declaration.code,'INVALID_SERVER_EXPORT')
  assert.match(declaration.hint,/action\(context\)/)
  assert.doesNotMatch(JSON.stringify(binding),/Private identifier/)
})

test('private, absolute and unfamiliar locations and arbitrary compiler output stay in the terminal', () => {
  const paths = ['/private/app/page.tsx', '../app/page.tsx', 'app/../page.tsx', 'app/foo.server/page.tsx',
    'app/api/route.ts', 'app/private/page.tsx', 'app/page.tsx?private', 'app/page.tsx\nprivate']
  const errors = paths.map(file => ({ text: 'private error', location: { file, line: 1, column: 1 } }))
  for (const result of buildIssues({ errors }, known)) {
    assert.equal(result.file, undefined)
    assert.equal(result.line, undefined)
    assert.equal(result.column, undefined)
    assert.doesNotMatch(JSON.stringify(result), /private/)
  }
  const issues = buildIssues({ errors: Array(100).fill(errors[0]) })
  assert.equal(issues.length, 8)
  assert.equal(issues[0].file, undefined)
  assert.doesNotMatch(JSON.stringify(buildIssues(new Error('/private/path'))), /private/)
})

test('route conflicts explain both files while malformed segments and config values stay private', () => {
  const error = new Error('Ambiguous route /hello/[] in ' + page + ' and app/hello/[slug]/page.tsx. Move one to a different literal path.')
  const [conflict] = buildIssues(error, known)
  assert.match(conflict.message, /\[name\].*\[slug\]/)
  assert.match(conflict.hint, /literal path/)
  const [segment] = buildIssues(new Error('Invalid segment "private$" in app/private$/page.tsx.'))
  assert.equal(segment.code, 'INVALID_SEGMENT')
  const [config] = buildIssues(new Error('vessel.config.json: Unknown property "private".'))
  assert.equal(config.code, 'INVALID_CONFIG')
  assert.doesNotMatch(JSON.stringify([segment, config]), /private/)
})

test('syntax frames omit strings and comments, and mask every name and number', () => {
  function shape(lineText) {
    const location = { file: page, line: 2, column: 15, lineText }
    const errors = [{ text: 'Unexpected token', location }]
    return buildIssues({ errors }, known)[0].frame?.[0].text
  }
  assert.equal(shape('const Marker = ;'), 'const …      = ;')
  assert.equal(shape('if (Marker > 1234) {'), 'if (…      > …   ) {')
  for (const line of ['const x = "private"', 'const x = `private`', 'const x = ; // private',
    '/* private */', 'const x = ' + 'x'.repeat(200)]) assert.equal(shape(line), undefined)
})

test('fatal boundary errors beyond the overlay limit still stop dev startup', () => {
  const errors = Array(8).fill({ text: 'Unexpected token' })
  assert.equal(recoverableBuild({ cause: { errors } }), true)
  errors.push({ text: 'Server-only dependency reached browser code.' })
  assert.equal(recoverableBuild({ cause: { errors } }), false)
  assert.equal(recoverableBuild(new Error('Declare load and cache directly.')), false)
})

test('actual dev compiler errors produce useful locations without source or module names', async t => {
  mkdirSync(join(root, '.work'), { recursive: true })
  const dir = mkdtempSync(join(root, '.work/dev-issues-'))
  mkdirSync(join(dir, 'app'))
  const builder = compiler(dir, join(dir, '.bless'), true)
  t.after(async () => {
    await builder.dispose()
    rmSync(dir, { recursive: true, force: true })
  })
  async function check(source, code, recoverable = true) {
    writeFileSync(join(dir, 'app/page.tsx'), source)
    await assert.rejects(builder.run(new Set()), error => {
      assert.equal(recoverableBuild(error), recoverable)
      const [issue] = buildIssues(error)
      assert.equal(issue.kind, 'build')
      assert.equal(issue.code, code)
      assert.equal(issue.file, 'app/page.tsx')
      assert.equal(issue.line, 2)
      assert.ok(issue.column > 0)
      assert.doesNotMatch(JSON.stringify(issue), /private|Marker/)
      return true
    })
  }
  await check('// private\nimport Marker from "private-missing-dependency"\nexport default function Page() {return <Marker />}',
    'IMPORT_NOT_FOUND')
  await check('// private\nconst Marker = ;', 'SYNTAX_ERROR')
  const fallback = builder.fallback()
  assert.ok(fallback.routes.every(route => route.pending && !route.server && !route.browser))
  assert.ok(fallback.assets.some(asset => asset.path === fallback.boot))
  assert.doesNotMatch(JSON.stringify(fallback), /private|Marker/)
  await check('// private\nexport default function Page(){return <Marker></private>}', 'SYNTAX_ERROR')
  await check('// private\nexport const {load} = JSON.parse("{}"); export default () => null', 'INVALID_SERVER_EXPORT', false)
  await check('// private\nexport const cache = {seconds: -1}; export default () => null', 'INVALID_CACHE', false)
  writeFileSync(join(dir, 'app/page.tsx'), 'export default function Page(){ return <h1>Fixed</h1> }')
  const fixed = await builder.run(new Set())
  assert.ok(fixed.routes[0].server && fixed.routes[0].browser)
  assert.equal(fixed.boot, fallback.boot)
})
