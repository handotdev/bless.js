#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { createInterface } from 'node:readline/promises'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { clean, err, out } from './terminal.mjs'

const home = dirname(dirname(fileURLToPath(import.meta.url)))
const read = file => JSON.parse(readFileSync(join(home, file), 'utf8'))
const { version } = read('package.json')
const installArgs = ['ci', '--ignore-scripts', '--include=dev', '--include=optional']
const example = 'npx create-vessel-app@latest my-app'
let heading = false

function header() {
  out.header(version, ['Create a React app', 'TypeScript'])
  heading = true
}

function help() {
  header()
  if (!out.interactive) out.write('')
  out.group('Create an app', [
    [example, 'Create a new folder'],
    ['npx create-vessel-app@latest .', 'Use the current empty folder']
  ])
  out.group('Options', [
    ['-y, --yes', 'Default to my-vessel-app'],
    ['--no-install', 'Create the files and install later'],
    ['--offline', 'Use cached dependencies only'],
    ['-h, --help', 'Show this help'],
    ['-v, --version', 'Print the installed version']
  ])
  out.write('  ' + out.muted('Node.js 22.18+  ·  npm 10+') + '\n')
}

async function ask() {
  if (!process.stdin.isTTY || !process.stdout.isTTY)
    throw Error(`Provide a directory or use --yes.\n\n  ${example}`)
  const prompt = createInterface({ input: process.stdin, output: process.stdout })
  try {
    return (await prompt.question('  ' + out.rose('›') + ' Project directory ' + out.muted('(my-vessel-app)') + '  ')).trim() || 'my-vessel-app'
  } finally {
    prompt.close()
  }
}

function validate(dest) {
  const entry = lstatSync(dest, { throwIfNoEntry: false })
  if (!entry) return
  if (!entry.isDirectory()) throw Error(`${dest} is a file or symlink. Choose an empty directory.`)
  const conflicts = readdirSync(dest).filter(name => !['.git', '.DS_Store'].includes(name))
  if (conflicts.length) throw Error(`${dest} already contains files. Choose an empty directory. Nothing was changed.`)
}

function runNpm(args, cwd, stdio) {
  const cli = process.env.npm_execpath
  const options = { cwd, stdio, encoding: 'utf8', env: { ...process.env, npm_config_workspaces: 'false', npm_config_progress: 'false' } }
  return cli && basename(cli) === 'npm-cli.js'
    ? spawnSync(process.execPath, [cli, ...args], options)
    : spawnSync('npm', args, options)
}

function steps(path, install) {
  const quoted = /^[a-zA-Z0-9_./-]+$/.test(path) ? path : "'" + path.replaceAll("'", "'\\''") + "'"
  const lines = []
  if (resolve(path) !== process.cwd()) lines.push('cd ' + (path.startsWith('-') ? './' : '') + quoted)
  if (install) lines.push(['npm', ...installArgs].join(' '))
  lines.push('npm run dev')
  return lines.map(line => '  ' + line).join('\n')
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: {
    offline: { type: 'boolean' }, 'no-install': { type: 'boolean' },
    yes: { type: 'boolean', short: 'y' }, help: { type: 'boolean', short: 'h' },
    version: { type: 'boolean', short: 'v' }
  } })
  if (values.help) return help()
  if (values.version) return console.log(version)
  const [major, minor] = process.versions.node.split('.').map(Number)
  if (major < 22 || (major === 22 && minor < 18))
    throw Error(`Node.js 22.18+ is required. Found ${process.version}. Upgrade Node.js and try again.`)
  if (positionals.length > 1) throw Error(`Expected one directory. Quote paths containing spaces.\n\n  ${example}`)
  if (out.interactive) header()
  const path = positionals[0] ?? (values.yes ? 'my-vessel-app' : await ask())
  if (!path.trim() || /[\x00-\x1f\x7f]/.test(path)) throw Error('Enter a directory name without control characters.')
  const dest = resolve(path)
  validate(dest)
  const install = !values['no-install']
  if (install) {
    const npm = runNpm(['--version'], process.cwd(), 'pipe')
    if (npm.status !== 0 || !(parseInt(npm.stdout, 10) >= 10))
      throw Error('Install npm 10+ or use --no-install to write the files only.')
  }

  const pkg = read('template/package.json')
  const lock = read('runtime/starter-lock.json')
  const name = basename(dest).toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100)
  pkg.name = lock.name = lock.packages[''].name = name || 'my-vessel-app'
  if (!heading) header()
  out.write(out.rows([['Project', out.bold(clean(basename(dest)))], ['Location', clean(dest)]]))
  mkdirSync(dest, { recursive: true })
  // Recent Node releases apply errorOnExist to the root directory too.
  // Copy its children so we can keep exclusive writes even for an existing repo.
  const template = join(home, 'template')
  const filter = file => !['package.json', '.DS_Store', '.git', 'node_modules', '.vessel'].includes(basename(file))
  for (const entry of readdirSync(template)) {
    const source = join(template, entry)
    if (filter(source)) cpSync(source, join(dest, entry), { recursive: true, force: false, errorOnExist: true, filter })
  }
  const runtime = join(home, 'runtime/vesseljs.tgz')
  if (existsSync(runtime)) {
    mkdirSync(join(dest, 'vendor'))
    cpSync(runtime, join(dest, 'vendor/vesseljs.tgz'), { force: false, errorOnExist: true })
  }
  const write = (file, content) => writeFileSync(join(dest, file), content + '\n', { flag: 'wx' })
  write('package.json', JSON.stringify(pkg, null, 2))
  write('package-lock.json', JSON.stringify(lock, null, 2))
  write('.gitignore', 'node_modules/\n.vessel/\n.vercel/\n.data/\ndist/\n*.tsbuildinfo\n.env*\n.DS_Store')
  if (install) {
    out.write('\n  ' + out.muted('Installing Vessel, React and TypeScript…'))
    const started = performance.now()
    const result = runNpm([...installArgs, '--no-fund', '--no-audit',
      '--loglevel=error', values.offline ? '--offline' : '--prefer-offline'], dest, out.interactive ? ['ignore', 'ignore', 'inherit'] : 'inherit')
    if (result.status !== 0) {
      const message = values.offline ? 'The offline install failed. Retry with network access.' : 'Installation failed.'
      throw Error(`${message} Your files are ready. Resume with\n\n${steps(path, true)}\n`)
    }
    out.success('Installed dependencies', performance.now() - started)
  } else {
    out.write('')
    out.success('Created project files')
  }
  out.write('\n  ' + out.bold('Next steps') + '\n')
  out.write(out.rose(steps(path, !install)))
  out.write('\n  ' + out.muted('Edit app/page.tsx to get started.') + '\n')
}

main().catch(error => {
  if (!err.interactive) console.error('create-vessel-app · ' + error.message)
  else {
    if (!heading) err.header(version, ['Create a React app'])
    err.error(error.message)
    err.write('')
  }
  process.exitCode = 1
})
