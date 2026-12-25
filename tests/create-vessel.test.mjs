import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'vessel-create-test-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  const cwd = join(root, 'work')
  const cli = join(root, 'package/bin/create-vessel-app.mjs')
  for (const dir of ['work', 'package/bin', 'package/template/app', 'package/runtime'])
    mkdirSync(join(root, dir), { recursive: true })
  copyFileSync(new URL('../tools/npm/create.mjs', import.meta.url), cli)
  copyFileSync(new URL('../tools/npm/terminal.mjs', import.meta.url), join(root, 'package/bin/terminal.mjs'))
  const pkg = { name: 'starter', version: '1.0.0', dependencies: { vesseljs: '1.0.0' } }
  const lock = { lockfileVersion: 3, packages: {
    '': pkg, 'node_modules/vesseljs': { version: '1.0.0', resolved: 'https://registry.invalid/vesseljs.tgz' }
  } }
  writeFileSync(join(root, 'package/package.json'), '{"version":"1.0.0"}')
  writeFileSync(join(root, 'package/template/package.json'), JSON.stringify(pkg))
  writeFileSync(join(root, 'package/runtime/starter-lock.json'), JSON.stringify(lock))
  writeFileSync(join(root, 'package/template/app/page.tsx'), 'starter')
  const env = { PATH: process.env.PATH, HOME: root, npm_config_cache: join(root, 'cache'),
    npm_config_offline: 'true', npm_config_update_notifier: 'false', npm_config_globalconfig: join(root, 'npmrc') }
  const run = (...args) => spawnSync(process.execPath, [cli, ...args], { cwd, env, encoding: 'utf8', timeout: 15000 })
  return { cwd, run, template: join(root, 'package/template') }
}

test('help and noninteractive usage explain how to start without writing files', t => {
  const { cwd, run } = fixture(t)
  const help = run('--help')
  assert.equal(help.status, 0, help.stderr)
  assert.match(help.stdout, /npx create-vessel-app@latest my-app/)
  for (const flag of ['--yes', '--no-install', '--offline']) assert.ok(help.stdout.includes(flag))
  const missing = run()
  assert.equal(missing.status, 1)
  assert.match(missing.stderr, /Provide a directory or use --yes/)
  assert.deepEqual(readdirSync(cwd), [])
})

test('--yes selects the default name and --no-install leaves a ready-to-install project', t => {
  const { cwd, run } = fixture(t)
  const result = run('--yes', '--no-install')
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /cd my-vessel-app\n  npm ci --ignore-scripts --include=dev --include=optional\n  npm run dev/)
  const app = join(cwd, 'my-vessel-app')
  const pkg = JSON.parse(readFileSync(join(app, 'package.json')))
  const lock = JSON.parse(readFileSync(join(app, 'package-lock.json')))
  assert.equal(pkg.name, 'my-vessel-app')
  assert.equal(lock.name, pkg.name)
  assert.deepEqual(lock.packages[''], pkg)
  assert.ok(!existsSync(join(app, 'node_modules')))
})

test('creating in the current directory preserves .git and omits a redundant cd', t => {
  const { cwd, run } = fixture(t)
  mkdirSync(join(cwd, '.git'))
  const head = join(cwd, '.git/HEAD')
  writeFileSync(head, 'ref: refs/heads/main')
  const result = run('.', '--no-install')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(readFileSync(head, 'utf8'), 'ref: refs/heads/main')
  assert.equal(readFileSync(join(cwd, 'app/page.tsx'), 'utf8'), 'starter')
  assert.doesNotMatch(result.stdout, /\n  cd /)
})

test('an existing directory keeps its metadata while the app receives only template files', t => {
  const { cwd, run, template } = fixture(t)
  const app = join(cwd, 'new app')
  mkdirSync(app)
  writeFileSync(join(app, '.DS_Store'), 'preserve')
  writeFileSync(join(template, '.DS_Store'), 'ignore')
  writeFileSync(join(template, '.dockerignore'), 'local')
  mkdirSync(join(template, 'app/node_modules'))
  writeFileSync(join(template, 'app/.DS_Store'), 'ignore')
  const result = run('new app', '--no-install')
  assert.equal(result.status, 0, result.stderr)
  assert.equal(readFileSync(join(app, '.DS_Store'), 'utf8'), 'preserve')
  assert.equal(readFileSync(join(app, '.dockerignore'), 'utf8'), 'local')
  assert.deepEqual(readdirSync(join(app, 'app')), ['page.tsx'])
  assert.equal(JSON.parse(readFileSync(join(app, 'package.json'))).name, 'new-app')
})

test('existing files and broken symlinks are refused without changing the destination', t => {
  const { cwd, run } = fixture(t)
  writeFileSync(join(cwd, 'package.json'), '{}')
  const conflict = run('.', '--no-install')
  assert.equal(conflict.status, 1)
  assert.match(conflict.stderr, /already contains files/)
  assert.deepEqual(readdirSync(cwd), ['package.json'])
  assert.equal(readFileSync(join(cwd, 'package.json'), 'utf8'), '{}')
  symlinkSync('missing', join(cwd, 'link'), 'dir')
  const link = run('link', '--no-install')
  assert.equal(link.status, 1)
  assert.match(link.stderr, /symlink/)
  assert.ok(lstatSync(join(cwd, 'link')).isSymbolicLink())
  assert.ok(!existsSync(join(cwd, 'missing')))
})

test('a cold offline cache leaves the app intact and prints shell-quoted recovery steps', t => {
  const { cwd, run } = fixture(t)
  const name = "Ada's app"
  const result = run(name, '--offline')
  assert.equal(result.status, 1, result.stderr)
  assert.match(result.stderr, /ENOTCACHED/)
  assert.match(result.stderr, /offline install failed/)
  assert.ok(result.stderr.includes("  cd 'Ada'\\''s app'\n  npm ci --ignore-scripts --include=dev --include=optional\n  npm run dev"), result.stderr)
  assert.equal(readFileSync(join(cwd, name, 'app/page.tsx'), 'utf8'), 'starter')
  assert.ok(existsSync(join(cwd, name, 'package-lock.json')))
})
