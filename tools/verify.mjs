// Fresh results go to an isolated directory. Only the explicit release
// recording mode updates the checked-in reports.
import { mkdirSync,mkdtempSync,readdirSync,existsSync,writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join,relative } from 'node:path'
import assert from 'node:assert/strict'
import { root, json, digest } from '../tests/support.mjs'

assert.equal(process.cwd(),root.replace(/\/$/,''),'Run npm run verify from this checkout')
mkdirSync(join(root,'.work'),{recursive:true})
const record=process.argv.includes('--record')
const output=record?join(root,'evidence'):mkdtempSync(join(root,'.work/verify-'))
const meta=json('artifacts/manifest.json')
const binary='packages/blessjs/bin/bless-'+process.platform+'-'+process.arch
const report={
  started:new Date(),command:'npm run verify'+(record?' -- --record':''),
  system:process.platform+'-'+process.arch,node:process.version,lock:digest('package-lock.json'),
  artifacts:Object.fromEntries([meta.framework,meta.generator].map(pkg=>[pkg.name,pkg.sha256])),
  passed:false,checks:[]
}
const env={...process.env,BLESS_EVIDENCE_ROOT:output,npm_config_userconfig:'/dev/null',npm_config_offline:'true',
  npm_config_ignore_scripts:'true',npm_config_cache:join(root,'.work/npm'),npm_config_update_notifier:'false'}
const save=()=>writeFileSync(join(output,'verification.json'),JSON.stringify(report,null,2)+'\n')
const step=(title,args,limit=150000)=>{
  const start=performance.now()
  console.log('\n✦ '+title)
  const result=spawnSync(process.execPath,args,{cwd:root,env,encoding:'utf8',timeout:limit,maxBuffer:2*1024*1024})
  const captured=[result.stdout,result.stderr].filter(Boolean).join('\n').replaceAll(root,'./').trim()
  const ok=result.status===0
  report.checks.push({title,args,ok,ms:Math.round(performance.now()-start),result:captured.slice(-8000)})
  save()
  if (!ok) {
    console.error(captured)
    throw result.error??Error(title+' failed, code '+result.status+', signal '+result.signal)
  }
  console.log(captured.split('\n').filter(s=>!s.startsWith('  duration_ms')).slice(-5).join('\n'))
}
try {
  for (const pkg of [meta.framework,meta.generator]) assert.equal(digest(join(root,'artifacts',pkg.file)),pkg.sha256)
  if(!existsSync(binary)) step('Restore the exact native listeners',['tools/restore.mjs'])
  for(const native of meta.native) assert.equal(digest(join(root,'packages/blessjs/bin',native.file)),native.sha256,native.file)
  for(const f of meta.framework.files) assert.ok(existsSync(join(root,'packages/blessjs',f)),f)
  report.native=digest(binary)
  report.tools={chromeDriver:json('node_modules/playwright/package.json').version,axe:json('node_modules/axe-core/package.json').version}
  step('Unit, compiler and benchmark integrity',['--test',...readdirSync('tests').filter(f=>f.endsWith('.test.mjs')).map(f=>'tests/'+f),'bench/harness.test.mjs'])
  step('Native listener and private renderer',['native/check.mjs',binary])
  step('Development error modal, copy and edit recovery',['tests/dev-overlay.mjs'])
  step('Direct static delivery without renderer',['native/static-check.mjs',binary])
  step('Slow clients, deadlines, worker death and drain',['native/reliability.mjs',binary])
  step('Clean-room starter from local tarballs',['tools/smoke.mjs'])
  step('Literal README with npm, real Ctrl-C and production scripts',['tools/readme.mjs'])
  step('SQLite and React in one page on the installed starter',['tools/crate.mjs'])
  step('Rehearse the repository setup guide',['tools/tour.mjs'])
  step('Installed packages, lifecycle and full-stack integration',['tools/packed.mjs'],240000)
  step('Interrupt the installed CLI during directory creation on both engines',['tools/interrupt-check.mjs'])
  step('Explain one real page and diagnose a heavy import',['tools/explain-proof.mjs'])
  step('Shop keyboard, touch, session and accessibility checks',['tools/shop-test.mjs'])
  step('Documentation site, code examples and screenshots',['tools/docs-test.mjs'])
  step('Match package, README, browser, native and Docker evidence',['tools/check-release.mjs'])
  step('Verify Firefox and WebKit evidence for the installed packages',['tools/browser-matrix.mjs','--audit'])
  step('Verify HTTPS and replacement-container evidence',['tools/proxy-test.mjs','--audit'])
  step('Verify Linux starter edit and route lifecycle',['tools/linux-starter.mjs','--audit'])
  step('Check the project guides and relative links',['tools/check-guides.mjs'])
  step('Recompute seven native experiment summaries',['native/experiments/audit.mjs'])
  for(const name of ['hop-final','hop-a1','hop-r2','hop-r3']) step('Recompute both private socket directions · '+name,['native/experiments/hops.mjs',name,'audit'])
  step('Recompute sustained traffic and edit retention',['tools/audit-soak.mjs'])
  step('Check detection of the deliberate renderer pause',['tools/pause.mjs','pause-calibration','audit'])
  step('Recompute renderer and client clock overlaps',['tools/pause.mjs','renderer-pause','audit'])
  step('Recheck pause calibration after the startup fix',['tools/pause.mjs','pause-calibration-r3','audit'])
  step('Recheck matched renderer clocks after the startup fix',['tools/pause.mjs','renderer-pause-r3','audit'])
  step('Recompute navigation paths and deferred bytes',['tools/audit-sections.mjs'])
  step('Recompute paired API and unchanged SSR trials',['bench/response-pairs.mjs','response-alternating','audit'])
  step('Compare saved edit pairs from installed distributions',['bench/edit-pairs.mjs','edit-pairs','audit'])
  step('Compare paired edits before and after the startup fix',['bench/edit-pairs.mjs','startup-edits','audit'])
  step('Recheck the second paired series with independent event counts',['bench/edit-pairs.mjs','startup-edits-repeat','audit'])
  for(const label of ['alpha-baseline','dev-memory','native-cost','scale-1000','scale-index','scale-dev','scale-active','scale-discovery',
    'response-before','response-direct','release','release-final','native-final','alpha-1','native-a1','alpha-1-r2','native-r2',
    'alpha-1-r3','alpha-1-r3-repeat','native-r3']) {
    const dir='evidence/bench/'+label
    step('Audit '+label+' from raw samples',['bench/audit.mjs',dir])
  }
  step('Check the full repeat against its power observations',['bench/power.mjs','alpha-1-r3-repeat','audit'])
  step('Check measured tables and runtime identity',['bench/score.mjs'])
  report.passed=true
} finally {
  report.finished=new Date()
  save()
  console.log('\n'+(report.passed?'Passed':'Incomplete')+' · '+relative(root,join(output,'verification.json')))
}
