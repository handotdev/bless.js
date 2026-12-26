// Optional local verification of both Linux distributions. Only a disposable
// package and the test drivers enter the containers. No host folders, network,
// package installs or access to source are needed to serve the built app.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { build, command, json, root, text } from './support.mjs'
import { addDatabaseCheck, addProfile } from './packed-privacy.mjs'
import { testSDK } from './test-sdk.mjs'
import { nativeInventory } from '../tools/npm/stage-native.mjs'

const base = text(join(root,'tools/npm/template/Dockerfile.vercel')).match(/^FROM (\S+) AS base$/m)[1]
const image = process.env.VESSEL_TEST_IMAGE || base
const release = nativeInventory()

function check(target) {
  const dir = mkdtempSync(join(root,'.work/linux-runtime-'))
  const app = join(dir, 'probe')
  const env = { ...process.env, VESSEL_RUNTIME_CACHE:join(dir,'cache'), npm_config_offline:'true' }
  try {
    mkdirSync(join(app, 'app'), { recursive:true })
    copyFileSync(join(root,'tests/fixture/tsconfig.json'),join(app,'tsconfig.json'))
    const bin = testSDK(app, {target})
    addDatabaseCheck(app)
    addProfile(app, 'vessel-react')
    command(app, ['build','--standalone','--target',target,'--offline'], env, bin)
    const report = json(join(app,'.vessel/build/standalone.json'))
    assert.equal(report.target, target)
    assert.equal(report.hostSha256, release.hosts[target].sha256)
    copyFileSync(join(app,'dist/probe'), join(app, 'native'))
    const readme = text(join(app,'node_modules/vessel-react/README.md'))
    for (const [route, heading] of [['upload','Read a file in a page action'],['stream','Stream slower data with Suspense']]) {
      const source = readme.split('## ' + heading)[1].split('```tsx\n')[1].split('```')[0]
      mkdirSync(join(app,'app',route))
      writeFileSync(join(app,'app',route,'page.tsx'),source)
    }
    build(app, env, bin)
    copyFileSync(join(root,'tests/support.mjs'),join(app,'support.mjs'))
    copyFileSync(join(root,'tests/packed-privacy.mjs'),join(app,'packed-privacy.mjs'))
    copyFileSync(join(root,'standalone/tests/service.mjs'),join(app,'service.mjs'))
    writeFileSync(join(app,'check.mjs'), `
      import { launch } from './service.mjs'
      import { serve } from './support.mjs'
      import { checkDatabase, checkProfile, checkNavigations, deployment } from './packed-privacy.mjs'
      import assert from 'node:assert/strict'
      const host = ${JSON.stringify(release.hosts[target])}
      assert.equal(process.platform + '-' + process.arch,host.target)
      const standalone = await launch('./native',{cwd:process.cwd(),env:deployment})
      try {
        await checkDatabase(standalone,host)
        await checkProfile(standalone.url)
      } finally { await standalone.stop() }
      for (const engine of ['blood','node']) {
        const server = await serve(process.cwd(),{ engine,bin:'node_modules/vessel-react/bin/vessel.mjs',
          env:{...process.env,...deployment,VESSEL_ACCESS_LOG:'json'} })
        try {
          await checkProfile(server.url)
          await checkNavigations(server.url)
          const html = await server.get('/stream')
          assert.equal(html.status,200)
          assert.ok(html.headers.get('x-vessel-request-id'))
          assert.match(await html.text(),/Finding a book.*Moonrise.*<\\/html>/s)
          const body = new FormData()
          body.set('note',new File(['Hello from Linux'], 'hello.txt'))
          const response = await server.get('/upload',{method:'POST',headers:{origin:'https://records.example:8443'},body,redirect:'manual'})
          assert.equal(response.status,303)
          assert.equal(new URL(response.headers.get('location'),server.url).search,'?words=3')
          console.log(host.target,engine,'verified identity isolation, cached navigation, streamed SSR and multipart submission')
        } catch(error) { console.error(server.logs().slice(-1000)); throw error }
        finally { await server.stop() }
      }
    `)
    const maxBuffer = 128 * 1024 * 1024
    const input = execFileSync('tar',['--format=ustar','-cf','-','package.json','native','node_modules','.vessel/build',
      'check.mjs','support.mjs','packed-privacy.mjs','service.mjs'],
      {cwd:app,maxBuffer,env:{...process.env,COPYFILE_DISABLE:'1'}})
    const platform = target === 'linux-x64' ? 'linux/amd64' : 'linux/arm64'
    execFileSync('docker',['run','--rm','--network=none','--read-only','--cap-drop=ALL','--user','65532:65532',
      '--pull=never','--platform',platform,'--tmpfs','/tmp:rw,exec,mode=1777,size=256m',
      '--workdir','/tmp','-i',image,'sh','-c','tar -xf - && node check.mjs'],
      {input,stdio:['pipe','inherit','inherit'],timeout:180000})
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

for (const target of ['linux-arm64','linux-x64']) check(target)
