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

const template = text(join(root,'tools/npm/template/Dockerfile.vercel'))
const base = template.match(/^FROM (\S+) AS base$/m)[1]
const image = process.env.VESSEL_TEST_IMAGE || base
const release = nativeInventory()

async function probeEntry() {
  const { default: assert } = await import('node:assert/strict')
  const { readFileSync } = await import('node:fs')
  const { setTimeout: wait } = await import('node:timers/promises')
  assert.equal(process.getuid(),65532)
  assert.equal(process.env.NODE_ENV,'production')
  const get = (path,headers) => fetch('http://127.0.0.1' + path,{headers,signal:AbortSignal.timeout(5000)})
  async function worker(previous) {
    for (let i=0; i<100; i++) {
      try {
        const res = await get('/renderer')
        if (previous && res.status===502) { await res.text(); await wait(50); continue }
        assert.equal(res.status,200)
        const {pid,parent}=await res.json()
        assert.equal(parent,1)
        assert.ok(Number.isSafeInteger(pid) && pid>1 && pid!==previous && pid!==process.pid)
        assert.match(readFileSync('/proc/'+pid+'/cmdline','utf8'),/\/renderer\.mjs\0/)
        return pid
      } catch (error) {
        if (error.cause?.code!=='ECONNREFUSED') throw error
        await wait(100)
      }
    }
    throw Error('Container entrypoint never became ready')
  }
  const first=await worker()
  assert.match(readFileSync('/proc/1/cmdline','utf8'),/--supervise\0/)
  const res=await get('/public-page')
  assert.equal(res.headers.get('x-bless-cache'),'prerender')
  assert.match(await res.text(),/<main>Public<\/main>/)
  process.kill(first,'SIGKILL')
  await worker(first)
  const live=await get('/public-page',{'x-user':'test'})
  assert.equal(live.headers.get('x-bless-cache'),'fresh')
  assert.match(await live.text(),/<main>Private<\/main>/)
}

// Docker sends stop signals to PID 1, which has special behavior on Linux.
// Start the template's actual command without an intervening init process.
// Only the packaged app is streamed in, without mounts or network access.
function checkEntrypoint(target,platform,input) {
  const docker=(args,options={})=>execFileSync('docker',args,{
    encoding:'utf8',timeout:60000,...options
  }).trim()
  const entry=JSON.parse(template.match(/^ENTRYPOINT (.*)$/m)[1])
  const port=template.match(/^ENV NODE_ENV=production PORT=(\d+)$/m)[1]
  assert.equal(port,'80')
  const container=docker(['run','--detach','--network=none','--read-only','--cap-drop=ALL',
    '--user','65532:65532','--pull=never','--platform',platform,
    '--tmpfs','/tmp:rw,exec,mode=1777,size=64m',
    '--tmpfs','/app:rw,exec,mode=1777,size=256m','--workdir','/app',
    '-e','NODE_ENV=production','-e','PORT='+port,'--entrypoint','/bin/sh',image,
    '-ec','i=0; while [ ! -f .ready ]; do i=$((i+1)); test "$i" -lt 300; sleep 0.1; done; exec "$@"','runner',...entry])
  assert.match(container,/^[0-9a-f]{64}$/)
  try {
    docker(['exec','-i',container,'sh','-ec',
      'tar -xf - && mkdir -p node_modules/.bin && ln -s ../vessel-react/bin/vessel.mjs node_modules/.bin/vessel && touch .ready'],{input})
    docker(['exec',container,'node','-e','('+probeEntry.toString()+')()'])
    docker(['stop','-t','8',container])
    assert.equal(docker(['inspect','-f','{{.State.ExitCode}}',container]),'0')
    console.log(target,'verified the generated entrypoint at PID 1, renderer replacement and Docker stop')
  } catch (error) {
    console.error(docker(['logs',container]).slice(-1000))
    throw error
  } finally { docker(['rm','-f',container]) }
}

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
    mkdirSync(join(app,'app/public-page'))
    mkdirSync(join(app,'app/renderer'))
    mkdirSync(join(app,'public'),{recursive:true})
    writeFileSync(join(app,'public/bulk.bin'),Buffer.alloc(2 * 1024 * 1024 + 101,73))
    writeFileSync(join(app,'app/renderer/route.ts'),
      'export function GET(){return Response.json({pid:process.pid,parent:process.ppid})}')
    writeFileSync(join(app,'app/public-page/page.tsx'),`
      import type { LoadContext, PageProps } from 'vessel-react'
      export const prerender=true
      export function load({request}:LoadContext){
        return {title:request.headers.has('x-user')?'Private':'Public'}
      }
      export default function Page({data}:PageProps<typeof load>){return <main>{data.title}</main>}
    `)
    build(app, env, bin)
    copyFileSync(join(root,'tests/support.mjs'),join(app,'support.mjs'))
    copyFileSync(join(root,'tests/packed-privacy.mjs'),join(app,'packed-privacy.mjs'))
    copyFileSync(join(root,'standalone/tests/service.mjs'),join(app,'service.mjs'))
    writeFileSync(join(app,'check.mjs'), `
      import { launch } from './service.mjs'
      import { serve, eventually } from './support.mjs'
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
          const worker = async () => (await server.get('/renderer')).json()
          const managed = engine === 'blood' && typeof process.execve === 'function'
          const proxy = {forwarded:'for=192.0.2.7;proto=http','x-forwarded-for':'192.0.2.7',
            'x-forwarded-proto':'http','x-forwarded-host':'ignored.example','x-real-ip':'192.0.2.7'}
          const { pid, parent } = await worker()
          if (managed) {
            assert.equal(parent,server.pid)
            assert.notEqual(pid,server.pid)
            process.kill(pid,'SIGSTOP')
          }
          try {
            const get = (path,headers) => server.get(path,{headers,signal:AbortSignal.timeout(3000)})
            const page = await get('/public-page')
            assert.equal(page.headers.get('x-bless-cache'),'prerender')
            assert.match(await page.text(),/<main>Public<\\/main>/)
            const data = await get('/public-page',{...proxy,accept:'application/vnd.vessel+json'})
            assert.equal(data.headers.get('x-bless-cache'),'prerender')
            assert.equal((await data.json()).data.title,'Public')
            const file = await get('/bulk.bin')
            assert.equal(Buffer.from(await file.arrayBuffer()).equals(Buffer.alloc(2*1024*1024+101,73)),true)
            assert.equal((await get('/bulk.bin',{'if-none-match':file.headers.get('etag')})).status,304)
            const piece = await get('/bulk.bin',{range:'bytes=-73','if-range':file.headers.get('etag')})
            assert.equal(piece.status,206)
            assert.equal(piece.headers.get('content-range'),'bytes 2097180-2097252/2097253')
            assert.ok(Buffer.from(await piece.arrayBuffer()).equals(Buffer.alloc(73,73)))
          } finally { if (managed) process.kill(pid,'SIGCONT') }
          if (managed) {
            process.kill(pid,'SIGKILL')
            await eventually(async()=>{
              const next = await worker()
              return next.pid !== pid && next.parent === server.pid
            },10000)
            assert.match(server.logs(),/Restarting/)
          }
          const fresh = await server.get('/public-page',{headers:{...proxy,'x-user':'test'}})
          assert.equal(fresh.headers.get('x-bless-cache'),'fresh')
          assert.match(await fresh.text(),/<main>Private<\\/main>/)
          console.log(host.target,engine,'verified hybrid delivery, private fallback and pinned file revalidation',managed?'after renderer replacement':'')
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
    checkEntrypoint(target,platform,input)
    execFileSync('docker',['run','--rm','--network=none','--read-only','--cap-drop=ALL','--user','65532:65532',
      '--pull=never','--platform',platform,'--tmpfs','/tmp:rw,exec,mode=1777,size=256m',
      '--workdir','/tmp','-i',image,'sh','-c','tar -xf - && node check.mjs'],
      {input,stdio:['pipe','inherit','inherit'],timeout:180000})
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

for (const target of ['linux-arm64','linux-x64']) check(target)
