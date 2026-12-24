#!/usr/bin/env node
import { copyFileSync, cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { parseArgs } from 'node:util'
import { dirname, join, resolve, basename } from 'node:path'
import { fileURLToPath } from 'node:url'

const home = dirname(dirname(fileURLToPath(import.meta.url)))
const help = 'Usage  create-bless <directory> [--offline] [--no-install]'
function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    offline: { type: 'boolean' }, 'no-install': { type: 'boolean' }, help: { type: 'boolean', short: 'h' }
  } })
  if (values.help) return console.log(help)
  if (positionals.length !== 1 || !positionals[0].trim()) throw new Error(help)
  const dest = resolve(positionals[0])
  if (existsSync(dest) && (lstatSync(dest).isSymbolicLink() || !lstatSync(dest).isDirectory() || readdirSync(dest).length))
    throw new Error('Choose an empty directory. Existing files and symlinks are left untouched.')
  const runtime = join(home, 'runtime/blessjs.tgz')
  if (!existsSync(runtime)) throw new Error('This generator is missing the local runtime. Use the packed create-bless artifact.')
  const name = basename(dest).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100) || 'bless-app'
  mkdirSync(join(dest, 'vendor'), { recursive: true })
  cpSync(join(home, 'template'), dest, { recursive: true, filter: path => !['.bless','node_modules','.DS_Store'].includes(basename(path)) })
  copyFileSync(runtime, join(dest, 'vendor/blessjs.tgz'))
  const read = file => JSON.parse(readFileSync(file, 'utf8'))
  const save = (file, value) => writeFileSync(join(dest, file), JSON.stringify(value, null, 2) + '\n')
  const pkg = read(join(dest, 'package.json'))
  const lock = read(join(home, 'runtime/starter-lock.json'))
  pkg.name = lock.name = lock.packages[''].name = name
  save('package.json', pkg)
  save('package-lock.json', lock)
  writeFileSync(join(dest, '.gitignore'), 'node_modules/\n.bless/\n.data/\ndist/\n*.tsbuildinfo\n.env*\n.DS_Store\n')
  if (!values['no-install']) {
    const flags = ['ci','--no-fund','--no-audit','--ignore-scripts','--userconfig=/dev/null','--loglevel=error',
      '--registry=https://registry.npmjs.org/', values.offline ? '--offline' : '--prefer-offline']
    const result = spawnSync('npm', flags, { cwd: dest, stdio: 'inherit', env: { ...process.env, npm_config_workspaces: 'false' } })
    if (result.error || result.status !== 0)
      throw new Error('Files are ready, but dependency installation did not finish. Run npm ci from your new app.')
  }
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'"
  console.log(`\n✦ Vessel is ready. Edit app/page.tsx to make it yours.\n\n  cd ${quote(positionals[0])}\n${values['no-install'] ? '  npm ci\n' : ''}  npm run dev\n`)
}
try { main() } catch (error) { console.error('create-bless · ' + error.message); process.exitCode = 1 }
