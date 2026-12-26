// Rehearse a clean checkout from tracked files only, without .git, ignored
// build trees, parent dependencies, an npm user config or a Blood compiler.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync,existsSync,mkdirSync,mkdtempSync,realpathSync,rmSync,writeFileSync } from 'node:fs'
import { join,dirname } from 'node:path'
import { createRequire } from 'node:module'
import { root,evidence,digest,json } from '../tests/support.mjs'

const room=realpathSync(mkdtempSync('/tmp/bless-source-'))
const app=join(room,'Bless checkout')
const cache=join(app,'.work')
const cold=process.argv.includes('--cold')
const env={HOME:join(room,'home'),LANG:'en_US.UTF-8',
  PATH:[dirname(process.execPath),'/usr/local/bin','/usr/bin','/bin','/usr/sbin','/sbin'].join(':'),
  npm_config_userconfig:'/dev/null',npm_config_offline:String(!cold),npm_config_update_notifier:'false'}
const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8'}).trim()
const record={started:new Date(),node:process.version,revision:git('rev-parse','HEAD'),passed:false,
  isolation:'git archive HEAD to fresh path with spaces, clean HOME, no NODE_PATH or parent node_modules',
  dependencies:cold?'empty npm caches, online only during the two locked installs':'offline, only npm cache content copied',steps:[]}
mkdirSync(join(root,'.work'),{recursive:true})
const out=join(process.env.BLESS_EVIDENCE_ROOT?evidence:mkdtempSync(join(root,'.work/archive-')),'clean')
mkdirSync(out,{recursive:true})
const save=()=>writeFileSync(join(out,'source-archive.json'),JSON.stringify(record,null,2)+'\n')
function run(cmd,args,cwd=app) {
  const start=performance.now()
  const command=[cmd,...args].join(' ')
  console.log('  '+command)
  try {
    const logs=execFileSync(cmd,args,{env:{...env,PWD:cwd},cwd,timeout:600000,encoding:'utf8',maxBuffer:8*1024*1024})
    record.steps.push({command,ms:Math.round(performance.now()-start),output:logs.replaceAll(room,'<room>').trim().slice(-220)})
    save()
    return logs
  } catch(e) {
    console.error(e.stdout?.slice(-1200))
    throw e
  }
}
try {
  for(let path=room;;path=dirname(path)) {
    assert.ok(!existsSync(join(path,'node_modules')))
    if(path===dirname(path)) break
  }
  mkdirSync(env.HOME)
  mkdirSync(app)
  git('archive','--format=tar','-o',join(room,'source.tar'),record.revision)
  execFileSync('tar',['-xf',join(room,'source.tar'),'-C',app])
  for (const name of ['.git','.work','.bless','node_modules','bench/next/node_modules','native/bin','packages/blessjs/bin/bless-darwin-arm64'])
    assert.ok(!existsSync(join(app,name)),name)
  if (!cold) for (const name of ['npm','bench-npm']) {
    const base=join(name,'_cacache')
    cpSync(join(root,'.work',base),join(cache,base),{recursive:true})
  }
  const inventory=json(join(app,'artifacts/manifest.json'))
  const hashes=()=>Object.fromEntries([inventory.framework,inventory.generator].map(pkg=>[pkg.name,digest(join(app,'artifacts',pkg.file))]))
  record.archives=hashes()
  record.locks=['package-lock.json','bench/next/package-lock.json','examples/docs/package-lock.json'].map(name=>digest(join(app,name)))
  run('npm',['ci','--ignore-scripts','--userconfig=/dev/null'])
  run('npm',['ci','--prefix','examples/docs','--ignore-scripts','--userconfig=/dev/null','--no-fund','--no-audit'])
  run('npm',['ci','--prefix','bench/next','--cache','.work/bench-npm','--userconfig=/dev/null','--ignore-scripts','--no-fund','--no-audit'])
  env.npm_config_offline='true'
  run('npm',['run','restore:legacy'])
  run('npm',['run','pack:local'])
  assert.deepEqual(hashes(),record.archives)
  assert.deepEqual(json(join(app,'artifacts/manifest.json')),inventory)
  record.identical=true
  run('npm',['run','create','--','my-app','--offline'])
  const generated=join(app,'my-app')
  const require=createRequire(join(generated,'package.json'))
  for (const dep of ['blessjs','react','react-dom','typescript']) {
    assert.ok(realpathSync(require.resolve(dep)).startsWith(join(generated,'node_modules/')),dep)
  }
  assert.equal(digest(join(generated,'vendor/blessjs.tgz')),inventory.framework.sha256)
  run('npm',['run','check'],generated)
  run('npm',['run','build'],generated)
  run('node',['tools/tour.mjs','--with-starter'])
  record.tour=json(join(app,'evidence/clean/tour.json'))
  assert.ok(record.tour.starter && record.tour.passed)
  const verify=run('npm',['run','verify'])
  const where=verify.match(/Passed · (\.work\/verify-[\w-]+\/verification\.json)/)
  assert.ok(where,'Missing verification summary')
  const result=json(join(app,where[1]))
  assert.ok(result.passed && result.checks.every(c=>c.ok))
  assert.deepEqual(result.artifacts,record.archives)
  record.verified=result.checks.map(c=>c.title)
  record.passed=true
  console.log('  ✓ Tracked files alone rebuilt both exact packages and passed '+record.verified.length+' independent groups')
} catch(e) {
  record.failure=e.message.replaceAll(room,'<room>').slice(0,600)
  throw e
} finally {
  record.finished=new Date()
  save()
  console.log('  Report · '+join(out,'source-archive.json'))
  rmSync(room,{recursive:true,force:true})
}
