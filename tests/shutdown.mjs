// Exercise shutdown in a real renderer. Keep the database open through the
// last write and make its commit observable from an independent process.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { build, cli, command, eventually, root, serve } from './support.mjs'
import { testSDK } from './test-sdk.mjs'

const packed = process.argv.includes('--packed')
const app = mkdtempSync(join(root, '.work/shutdown-'))
const sdk = packed ? 'vessel-react' : 'blessjs'
const route = join(app, 'app/result.txt/route.ts')
const source = `
  import { onShutdown } from '${sdk}/server'
  import { DatabaseSync } from 'node:sqlite'
  import { writeFileSync } from 'node:fs'
  import { setTimeout as wait } from 'node:timers/promises'
  export const prerender = true
  const db = new DatabaseSync(process.env.TEST_DB!)
  db.exec('CREATE TABLE entries(value TEXT); BEGIN')
  const timer = setInterval(() => {}, 60000)
  onShutdown(async () => {
    await wait(30)
    db.exec('COMMIT')
    db.close()
    clearInterval(timer)
  })
  const unregister = onShutdown(() => { throw Error('should never run') })
  unregister()
  export async function GET() {
    writeFileSync(process.env.TEST_READY!, 'started')
    await wait(300)
    db.exec("INSERT INTO entries VALUES ('saved')")
    return new Response('saved')
  }
`

function settings(name) {
  return { ...process.env, TEST_DB:join(app, name + '.sqlite'), TEST_READY:join(app,'.' + name) }
}
function check(env) {
  const db = new DatabaseSync(env.TEST_DB, {readOnly:true})
  try { assert.deepEqual(db.prepare('SELECT value FROM entries').all().map(row => row.value), ['saved']) }
  finally { db.close() }
}

try {
  mkdirSync(join(app,'app/result.txt'), {recursive:true})
  writeFileSync(join(app,'app/page.tsx'),'export default () => <main>Home</main>')
  copyFileSync(join(root,'tests/fixture/tsconfig.json'),join(app,'tsconfig.json'))
  const bin = packed ? testSDK(app) : cli
  writeFileSync(route, source)
  build(app, process.env, bin)
  for (const engine of ['node','blood']) for (const mode of ['start','dev']) {
    const env = settings(engine + mode)
    const server = await serve(app, {bin,engine,mode,env})
    try {
      const response = server.get('/result.txt').then(async r => [r.status, await r.text()])
      await eventually(() => readFileSync(env.TEST_READY,'utf8') === 'started')
      const [result] = await Promise.all([response, server.stop()])
      assert.deepEqual(result, [200,'saved'])
      assert.doesNotMatch(server.logs(), /left handles open|callback failed|exceeded/)
      check(env)
      console.log(engine, mode, 'drained a request, committed SQLite and closed a persistent timer')
    } finally { await server.stop() }
  }
  const env = settings('export')
  command(app, ['export'], env, bin)
  assert.equal(readFileSync(join(app,'dist/result.txt'),'utf8'),'saved')
  check(env)
  console.log('Static export released its database after rendering')
  // A third-party dependency may leave a live timer even after normal cleanup.
  writeFileSync(route, 'export const prerender=true; setInterval(() => {},60000); export function GET(){ return new Response("ready") }')
  const leaked = spawnSync(process.execPath, [bin, 'export'], { cwd:app, encoding:'utf8', timeout:20000 })
  assert.equal(leaked.status, 0, leaked.stderr)
  assert.match(leaked.stderr, /left handles open/)
  console.log('Static export finished with a warning for an unregistered interval')
  for (const engine of ['node','blood']) {
    const server = await serve(app, {bin,engine})
    try { assert.equal(await (await server.get('/result.txt')).text(), 'ready') }
    finally { await server.stop() }
    assert.match(server.logs(), /left handles open/)
    console.log(engine,'stopped with a warning for an unregistered interval')
  }
  if (packed) {
    writeFileSync(route, `import { onShutdown } from 'vessel-react/server'
      onShutdown(() => {}); export function GET() { return new Response('ok') }`)
    const env = { ...process.env, VESSEL_RUNTIME_CACHE:join(app,'.cache') }
    assert.throws(() => command(app, ['build','--standalone','--offline'], env, bin), /onShutdown/)
    console.log('Standalone rejected a Node lifecycle hook during the build')
  }
} finally { rmSync(app, { recursive:true, force:true }) }
