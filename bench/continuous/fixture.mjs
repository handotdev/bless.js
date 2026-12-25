import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { common, generate, wave } from '../fixture.mjs'
import { application, bundles } from '../../standalone/frameworks/fixture.mjs'
import { adapters, fingerprint, hash, read, root, save } from './suite.mjs'

export function lockFor(config, family) {
  const lock = read(join(root, config.locks[family]))
  checkLock(lock)
  return lock
}

export function checkLock(lock) {
  assert.equal(lock.lockfileVersion, 3)
  for (const [path, pkg] of Object.entries(lock.packages)) {
    if (!path) continue
    assert.match(pkg.resolved, /^https:\/\/registry\.npmjs\.org\/[^?#\\]+\.tgz$/, path)
    assert.match(pkg.integrity, /^sha512-[A-Za-z0-9+/]{86}==$/, path)
  }
  for (const [id, version] of Object.entries({ ...lock.packages[''].dependencies, ...lock.packages[''].devDependencies })) {
    assert.equal(lock.packages['node_modules/' + id].version, version, 'Pin an exact version of ' + id)
  }
}

// Archive just the production inputs from Git so an edited workspace or a stale
// .work/npm-release cannot be mistaken for the tested revision. No npm publish.
export function pack(dir, version, revision='HEAD') {
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  if (revision !== 'HEAD') {
    assert.match(revision,/^[0-9a-f]{40}$/, 'Expected a full local commit SHA')
  }
  const sha = git('rev-parse', '--verify', revision + '^{commit}')
  const tree = git('rev-parse', sha + '^{tree}')
  const source = join(dir, 'checkout')
  mkdirSync(source, { recursive: true })
  const archive = join(dir, 'source.tar')
  git('archive', '--format=tar', '--output=' + archive, sha, '--', 'LICENSE', 'package.json',
    'standalone/production/packages', 'standalone/vessel', 'packages/blessjs', 'tools/npm')
  execFileSync('tar', ['-xf', archive, '-C', source])
  execFileSync(process.execPath, ['tools/npm/pack.mjs'], {
    cwd: source, stdio: 'inherit', timeout: 180000,
    env: { ...process.env, VESSEL_NPM_VERSION: version, npm_config_offline: 'true' }
  })
  const release = join(source, '.work/npm-release')
  const { framework } = read(join(release, 'manifest.json'))
  assert.equal(framework.name, 'vessel-react')
  assert.equal(framework.filename, 'vessel-react-' + version + '.tgz')
  const file = join(release, framework.filename)
  const integrity = 'sha512-' + createHash('sha512').update(readFileSync(file)).digest('base64')
  assert.equal(integrity, framework.integrity)
  return { file, sha, tree, integrity }
}

function pagesRouter(dir, count) {
  const put = (file, body) => {
    const path = join(dir, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, body, { flag: 'wx' })
  }
  for (const name of ['catalog.server.ts','style.css']) put('app/' + name, common(name))
  put('app/view.tsx', '"use client"\nimport Link from "next/link"\n' +
    common('view.tsx').replace('<Link href=', '<Link prefetch={false} href='))
  put('public/wave.svg', wave)
  put('public/poster.svg', common('poster.svg'))
  put('pages/_app.tsx', `import type { AppProps } from 'next/app'
import '../app/style.css'
export default function App({ Component, pageProps }: AppProps) {
 return <><header>Frequency FM</header><Component {...pageProps} /></>
}`)
  for (let n = 0; n < count; n++) {
    const slug = n === 0 ? 'index' : n <= 2 ? null : 'r' + String(n - 2).padStart(4, '0')
    const file = ['index','records/[slug]','archive/[slug]'][n] || 'sets/' + slug
    const base = n ? '../../app/' : '../app/'
    put('pages/' + file + '.tsx', `import type { GetServerSidePropsContext } from 'next'
import View from '${base}view'
import { readRecord } from '${base}catalog.server'
export async function getServerSideProps({params}:GetServerSidePropsContext<{slug:string}>) {
 return {props:{data:await readRecord(${slug ? JSON.stringify(slug) : 'params!.slug'})}}
}
export default function Page({data}:{data:Awaited<ReturnType<typeof readRecord>>}) {return <View data={data}/>}
`)
  }
  put('pages/api/pulse.ts', "import type { NextApiRequest, NextApiResponse } from 'next'\n" +
    common('route.ts').replace('export function GET()', 'export default function pulse(req:NextApiRequest,res:NextApiResponse)')
      .replace('return Response.json(', 'return res.status(200).json('))
}

export function project(family, lock) {
  const template = family === 'vessel' ? read(join(import.meta.dirname,'pins/vessel/package.json'))
    : family === 'next' ? read(join(root, 'bench/next/package.json')) : structuredClone(bundles[family])
  const { dependencies, devDependencies } = lock.packages['']
  return { ...template, dependencies: { ...dependencies }, devDependencies: { ...devDependencies } }
}

export function fixture(config, target, dir, archive) {
  const { family, entry } = adapters[target.adapter]
  const lock = lockFor(config, family)
  const pkg = project(family, lock)
  const pin = lock.packages['node_modules/' + entry]
  assert(pin && pkg.dependencies[entry] === pin.version, 'Missing dependency for ' + family)
  const lockHash = fingerprint(lock)
  mkdirSync(dir, { recursive: true })
  if (family === 'vessel') {
    copyFileSync(join(root,'bench/bless/tsconfig.json'), join(dir,'tsconfig.json'))
    generate('bless', config.pages, dir)
    for (const file of readdirSync(join(dir,'app'), { recursive: true })) {
      if (!file.endsWith('.tsx')) continue
      const path = join(dir, 'app', file)
      writeFileSync(path, readFileSync(path,'utf8').replaceAll('"blessjs"', '"vessel-react"'))
    }
  } else if (family === 'next') {
    for (const file of ['tsconfig.json','next.config.mjs']) copyFileSync(join(root, 'bench/next', file), join(dir, file))
    if (target.adapter === 'next-app') generate('next', config.pages, dir)
    else pagesRouter(dir, config.pages)
  } else {
    application(family, config.pages, dir)
    if (family === 'router') copyFileSync(join(root, 'standalone/frameworks/router-node.mjs'), join(dir, 'router-node.mjs'))
  }
  const catalog = join(dir, family === 'start' ? 'src' : 'app', 'catalog.server.ts')
  assert.equal(readFileSync(catalog, 'utf8'), common('catalog.server.ts'))
  const inputs = {}
  for (const file of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || file.name === 'package.json') continue
    const path = join(file.parentPath, file.name)
    inputs[path.slice(dir.length + 1)] = hash(readFileSync(path))
  }
  const sourceHash = fingerprint([Object.entries(inputs).sort(), pkg.scripts])
  if (archive) {
    assert.equal(family, 'vessel')
    const path = 'file:candidate.tgz'
    copyFileSync(archive.file, join(dir, 'candidate.tgz'))
    pkg.dependencies[entry] = lock.packages[''].dependencies[entry] = pin.resolved = path
    pin.integrity = archive.integrity
  }
  writeFileSync(join(dir,'package.json'), JSON.stringify(pkg, null, 2) + '\n')
  save(join(dir,'package-lock.json'), lock)
  return { sourceHash, lockHash, integrity: pin.integrity, version: pin.version,
    react: pkg.dependencies.react, reactDom: pkg.dependencies['react-dom'] }
}
