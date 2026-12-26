// Compare regular production builds of the unchanged launch app, then
// measure the same project with an additional 100 distinct API handlers.
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { build, digest, json, root, serve } from '../../tests/support.mjs'
import { testSDK } from '../../tests/test-sdk.mjs'
import { checkHost } from './clock.mjs'

const [sources,location,iterations='12']=process.argv.slice(2)
const rounds=Number(iterations)
assert.ok(sources && location && Number.isSafeInteger(rounds) && rounds>=1 && rounds<=100,
  'Use build.mjs staged-launch-input new-results.json [rounds]')
assert(!existsSync(location))
const input=resolve(sources)
const receipt=join(root,'examples/docs/reports/evidence/input-receipt.json')
const stage=join(root,'.work/npm-release')
const sdk=json(join(stage,'manifest.json'))
const before=join(input,'apps/reference/vendor/vessel-react.tgz')
const reference='sha512-yjtOs5KG0RaJD9UC8sRAQzlJKI2c2bruL+HicjRXe/eTNlvS2r/r0dukMENFihtfTBUiJ0Om/jX3JLVQtRs4mg=='
const release={...sdk,version:'0.2.0-alpha.18',framework:{filename:basename(before),integrity:reference}}
const appRoot=join(input,'apps/vessel')
const spec=json(join(appRoot,'package.json'))
const versions={...spec.dependencies,...spec.devDependencies}
delete versions['vessel-react']
for(const [name,version] of Object.entries(versions))
  assert.equal(json(join(root,'node_modules',name,'package.json')).version,version)
const original=digest(receipt)
assert.equal(original,'5a78a7b21847c83656d665a22ec2f581a000b3f88da10f27769465d6fd2ba1e5')
const sourcesUsed=Object.entries(json(receipt).sources)
  .filter(([key])=>/^apps\/vessel\/(app\/|public\/|tsconfig\.json$)/.test(key))
function now() { return {wall:Date.now(),monotonic:Number(process.hrtime.bigint()/1000000n)} }
const data={node:process.version,platform:process.platform+'-'+process.arch,original,
  driver:digest(import.meta.filename),versions,reference,vessel:sdk.framework.integrity,
  files:sourcesUsed.length,rounds,blocks:[],clock:[now()]}
const directory=mkdtempSync(join(root,'.work/production-compilation-'))

function fixture(dir,version,extra) {
  const bin=testSDK(dir,version==='reference'?{sdkDir:dirname(before),manifest:release}:{})
  for (const [key,expected] of sourcesUsed) {
    const file=join(dir,key.slice('apps/vessel/'.length))
    mkdirSync(dirname(file),{recursive:true})
    copyFileSync(join(input,key),file)
    assert.equal(digest(file),expected)
  }
  for (let i=0;i<extra;i++) {
    const folder=join(dir,'app/api/record-'+i)
    mkdirSync(folder,{recursive:true})
    writeFileSync(join(folder,'route.ts'),'export function GET(request: Request) { return Response.json({id:'+i+
      ',viewer:'+(i%2?"request.headers.get('cookie')":'null')+'}) }\n')
  }
  return bin
}

function measure(dir,bin,version,extra) {
  const start=performance.now()
  const output=build(dir,process.env,bin)
  const elapsed=performance.now()-start
  const [,bundle,types]=output.match(/Bundle (\d+) ms and type check (\d+) ms/)??[]
  assert.ok(Number(bundle)>0 && Number(types)>0,output)
  const app=json(join(dir,'.vessel/build/manifest.json'))
  assert.equal(app.routes.length,101+extra)
  assert.equal(app.prerendered,undefined)
  assert.equal(app.routes.filter(r=>r.omitGetRequest).length,version==='vessel'?1+extra/2:0)
  const page=app.routes.find(route=>route.pattern==='/')
  const initial=page.js.reduce((total,path)=>total+app.assets.find(asset=>asset.path===path).bytes,0)
  assert.ok(initial>0)
  return {elapsed,bundle:Number(bundle),types:Number(types),build:app.id,initial}
}

async function checkOutput(dir,bin) {
  const app=json(join(dir,'.vessel/build/manifest.json'))
  const server=await serve(dir,{bin})
  try {
    for (const {pattern,kind} of app.routes) {
      const path=pattern.replace('[slug]','blue')
      const response=await server.get(path,{headers:{cookie:'session=build'}})
      assert.equal(response.status,200,path)
      assert.equal(response.headers.get('x-bless-engine'),'blood')
      if (kind==='page') {
        const html=await response.text()
        assert.match(html,/Listening room/)
        assert.match(html,/data-serial="[0-9a-f-]{36}"/)
      } else if (pattern==='/api/pulse') assert.equal((await response.json()).tracks,12)
      else {
        const id=Number(pattern.split('-').at(-1))
        assert.deepEqual(await response.json(),{id,viewer:id%2?'session=build':null})
      }
    }
    return app.routes.length
  } finally { await server.stop() }
}

async function trial(round,version,extra) {
  const dir=mkdtempSync(join(directory,'app-'))
  try {
    const bin=fixture(dir,version,extra)
    if (!round) {
      writeFileSync(join(dir,'app/failure.ts'),'const failure:string = null; export { failure }')
      assert.throws(()=>build(dir,process.env,bin),/TS2322/)
      assert(!existsSync(join(dir,'.vessel/build')))
      return
    }
    const clean=measure(dir,bin,version,extra)
    const repeat=measure(dir,bin,version,extra)
    assert.equal(clean.build,repeat.build)
    assert.equal(clean.initial,repeat.initial)
    const verified=await checkOutput(dir,bin)
    console.log(round,version,verified,clean.elapsed.toFixed(1),repeat.elapsed.toFixed(1))
    data.blocks.push({round,version,extra,verified,clean,repeat})
  } finally { rmSync(dir,{recursive:true,force:true}) }
}

try {
  for (const id of ['reference','vessel']) await trial(0,id,0)
  for (let round=1;round<=rounds;round++) {
    for (const extra of (round%2?[0,100]:[100,0])) {
      const reverse=(round-1)%4>=2
      for (const id of reverse?['vessel','reference']:['reference','vessel']) await trial(round,id,extra)
    }
  }
  data.clock.push(now())
  checkHost(data.clock)
  writeFileSync(location,JSON.stringify(data,null,2)+'\n',{flag:'wx'})
} finally { rmSync(directory,{recursive:true,force:true}) }
