// Exercise both ways a CLI is stopped while the first run directory is
// becoming visible. The separate lifecycle test also checks process groups
// and immediate reuse of the same port after an external signal.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { digest, evidence, execute, json, root } from '../tests/support.mjs'

const {framework,generator}=json('artifacts/manifest.json')
const hook=new URL('../tests/interrupt-at-create.mjs',import.meta.url)
const base=mkdtempSync('/tmp/bless-interrupt-')
const app=join(base,'First run')
const file=join(evidence,'integration','startup-interrupts.json')
const report={started:new Date(),node:process.version,system:process.platform+'-'+process.arch,
  runtime:framework.sha256,generator:generator.sha256,hook:digest(hook),rounds:10,checks:[],passed:false}
try {
  execute(process.execPath,[join(root,'tools/create.mjs'),app,'--offline'],base)
  assert.equal(digest(join(app,'vendor/blessjs.tgz')),report.runtime)
  const cli=join(app,'node_modules/blessjs/bin/bless.mjs')
  execute(process.execPath,[cli,'build'],app)
  for (const engine of ['blood','node']) for (const mode of ['start','dev']) for (const signal of ['SIGINT','SIGTERM']) {
    const row={engine,mode,signal,clean:0}
    report.checks.push(row)
    for (let i=0;i<report.rounds;i++) {
      const result=spawnSync(process.execPath,['--import',hook.href,cli,mode,'--port','0','--engine',engine],{
        cwd:app,encoding:'utf8',timeout:10000,killSignal:'SIGKILL',env:{...process.env,BLESS_TEST_INTERRUPT:signal}
      })
      if (result.error) throw result.error
      assert.match(result.stderr,/Interrupt at run directory creation/)
      assert.equal(result.status,0,result.stderr)
      assert.equal(result.signal,null)
      assert.equal(result.stdout.trim(),'','An interrupted CLI printed a ready URL')
      assert.deepEqual(readdirSync(join(app,'.bless')).filter(f=>f.startsWith('run-')),[])
      row.clean++
    }
    console.log('  ✓ '+engine+' '+mode+' · '+signal+' · '+row.clean+' clean stops')
  }
  report.passed=true
} finally {
  rmSync(base,{recursive:true,force:true})
  mkdirSync(join(evidence,'integration'),{recursive:true})
  report.finished=new Date()
  writeFileSync(file,JSON.stringify(report,null,2)+'\n')
}
