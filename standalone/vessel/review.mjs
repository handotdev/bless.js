// Replay the delivered evidence from a clean install. No compilers, build
// caches, running servers, browser downloads or Docker daemon are needed.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {relative,join} from 'node:path'
import {root,here,version,digest,artifacts} from './shared.mjs'

const flags=process.argv.slice(2)
const options=['--bench','--gzip']
assert(flags.every(x=>options.includes(x))&&new Set(flags).size===flags.length,
  'Usage: npm run review:vessel -- [--bench] [--gzip]')
assert.equal(process.cwd(),root,'Run from the workspace root')
function replay(name,...args){
  const file=join(here,name+'.mjs')
  console.log('\nnode',relative(root,file),...args)
  execFileSync(process.execPath,[file,...args],{cwd:root,stdio:'inherit'})
}

// Keep the signed-off SDK verification independent of later comparisons.
replay('check')
replay('clean-rebuild','fresh-copy-01','--check-fresh')
replay('sizes',flags.includes('--gzip')?'--gzip':'--check')
replay('endurance','--check')
replay('memory','--check')
replay('shop-check','example-03','--check')
replay('walkthrough','readme-01','--check')
replay('../examples/reading-list/check','reading-study-01','--check')
replay('../examples/drizzle/pack','--check')
replay('../examples/drizzle/check','drizzle-final-02','--check')
replay('../examples/drizzle/standalone','--check')
replay('../examples/website/check','website-01','--check')
for(const app of ['starter','hello','landing'])replay('container','--check',app+'-final-01')
for(const app of ['shop','library'])replay('storage','--check',app+'-volume-01')
replay('db-study','dbwait-cold-01','--check')
replay('lock','lock-wait-01','--check')
replay('link-study','link-large-01','--check')
replay('../frameworks/build-clock','build-clock-01','--check')
replay('../frameworks/build-timing','--check')
replay('../lab/recovery/run','handover-linux-01','all','--check')
if(flags.includes('--bench')){
  replay('../frameworks/run','--check')
  replay('../frameworks/phases','--check')
  replay('../frameworks/chart-proof','framework-page-final-03','--final')
  replay('../lab/wake/check','wake-check-01','--check')
  replay('../lab/wake/run','wake-study-01','--check')
  replay('../lab/wake/compare','--check')
  replay('../lab/latency/decode.test')
  replay('../lab/latency/run','latency-study-01','--check')
  replay('../lab/latency/compare','--check')
  const write='../lab/early-write/'
  for(const target of ['darwin-arm64','linux-arm64']){
    replay(write+'build','early-host-01',target,'--check')
    replay(write+'check','early-check-01',target,'--check')
  }
  replay(write+'native-test','early-native-03','--check')
  for(const os of ['mac','linux'])replay(write+os,'early-'+os+'-study-01','--check')
  replay(write+'compare','--check')
  const backlog='../lab/backlog/run'
  for(const target of ['darwin-arm64','linux-arm64']){
    replay(backlog,'build','backlog-host-01',target,'--check')
    replay(backlog,'check','backlog-check-01',target,'--check')
  }
  replay(backlog,'native-test','backlog-native-01','--check')
  for(const os of ['mac','linux'])replay(backlog,os,'backlog-'+os+'-study-01','--check')
  replay(backlog,'compare','--check')
  replay('../lab/backlog/shop-report','--check')
  replay('../lab/restore','--test')
  replay('../lab/drivers/mac','drivers-mac-study-01','--check')
  replay('../lab/drivers/linux','drivers-study-01','--check')
  replay('../lab/drivers/compare','--check')
  replay('../lab/drivers/page','--check')
  replay('../lab/drivers/screen','drivers-page-02','--check')
  replay('../lab/routes/check','index-proof-02','--check')
  replay('../lab/routes/build','index-host-01','darwin-arm64','--check')
  replay('../lab/routes/run','index-study-01','--check')
  replay('../lab/routes/check-js','index-js-proof-01','--check')
  replay('../lab/routes/node-control','index-js-study-01','--check')
  replay('../lab/routes/compare','--check')
  for(const label of ['repeat-01','repeat-02','varied-01'])replay('../lab/frames/run','frames-'+label,'--check')
  replay('../lab/frames/compare','--check')
  for(const mode of ['study','large'])replay('../lab/development/run','development-'+mode+'-01','--check')
  replay('../lab/development/compare','--check')
  for(const mode of ['study','large'])replay('../lab/development/refresh','jsx-'+mode+'-01','--check')
}
console.log('\nVessel',version,'verified',digest(join(artifacts,'SHA256SUMS')))
console.log('Replayed saved evidence. No live or external service was started.')
