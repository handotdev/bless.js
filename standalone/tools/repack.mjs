// Pack into two independent staging directories. Compare the compressed bytes.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'

const here=resolve(import.meta.dirname,'../..')
const pkgs=join(here,'standalone/artifacts/packages')
const label=process.argv[2]
assert(label && /^[a-z0-9-]+$/.test(label))
const out=join(here,'standalone/evidence/native','packages-'+label+'.json')
mkdirSync(resolve(out,'..'),{recursive:true})
assert(!existsSync(out))
const hash=path=>createHash('sha256').update(readFileSync(path)).digest('hex')
const report={started:new Date(),node:process.version,builds:[],passed:false}
const env={PATH:process.env.PATH,HOME:join(here,'.work'),npm_config_userconfig:'/dev/null',
  npm_config_offline:'true',npm_config_cache:join(here,'.work/npm'),npm_config_update_notifier:'false'}
try {
  for (const pass of [1,2]) {
    const start=performance.now()
    execFileSync('npm',['run','pack:standalone'],{cwd:here,stdio:'inherit',env})
    const manifest=JSON.parse(readFileSync(join(pkgs,'manifest.json')))
    const identities={manifest:hash(join(pkgs,'manifest.json'))}
    for (const pkg of [manifest.framework,manifest.generator]) {
      identities[pkg.name]=hash(join(pkgs,pkg.file))
      assert.equal(identities[pkg.name],pkg.sha256)
    }
    report.builds.push({pass,identities,wallMs:Math.round(performance.now()-start)})
  }
  assert.deepEqual(report.builds[0].identities,report.builds[1].identities)
  report.passed=true
} finally {
  report.ended=new Date()
  writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'})
}
