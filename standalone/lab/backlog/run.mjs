// Load the audited early-write harness in memory, applying the scheduling
// change only to this invocation. Keep the benchmark workers, fixtures,
// timings, shutdown checks and binary controls shared. All transformed
// files, this driver, the policy and the additional C test are hashed.
import {registerHooks} from 'node:module'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {join} from 'node:path'
import {replace,text} from '../../vessel/shared.mjs'

const dir=import.meta.dirname
const base=join(dir,'../early-write')
const sources=[import.meta.filename,join(dir,'policy.mjs'),join(dir,'probe.c')]
const paths=JSON.stringify(sources)
const proof='...'+paths
function change(name,code){
  const edit=(a,b)=>{code=replace(code,a,b)}
  if(name==='apply'){
    code="import {policy} from '../backlog/policy.mjs'\n"+code
    edit("bridge['queue.c']=q","bridge['queue.c']=policy(q)")
  }
  if(name==='build'){
    edit('import.meta.filename,body,hook','import.meta.filename,body,hook,'+proof)
    const grant='  const granted=includeWithdraw(definition)'
    edit(JSON.stringify(grant),JSON.stringify('  for(const file of '+paths+') record(file)\n'+grant))
  }
  if(name==='native-test'){
    edit("import.meta.filename,local('permit.test.c')","import.meta.filename,local('permit.test.c'),"+proof)
    code="import {text,replace} from '../../vessel/shared.mjs'\n"+code
    edit("copy(local('permit.test.c'),join(base,'permit.test.c'))",
      "save(join(base,'permit.test.c'),replace(replace(text(local('permit.test.c')),"+
      "'int main(void) {',text("+JSON.stringify(sources[2])+")+'\\nint main(void) {'),"+
      "'    normal();','    backlog();\\n    normal();'))")
  }
  if(name==='check'){
    edit('import.meta.filename,proof,input(target)','import.meta.filename,'+proof+',proof,input(target)')
    // With a queue the worker should *defer* while the client is busy.
    // Demand actual direct writes too, and require the saturated arm to
    // exercise the fallback. The C probe separately checks each path.
    edit("assert(complete>=v.replies*.9,'Early writes rarely exercised')",
      "assert(complete>=v.checks&& (workers!==1||deferred>0),'Exercise both delivery paths')")
  }
  if(name==='design'){
    edit('trial.counts[2]>trial.replies*.9','trial.counts[2]>=trial.checks&&(trial.workers!==1||trial.counts[4]>0)')
    edit("import.meta.filename,local('apply.mjs')","import.meta.filename,"+proof+",local('apply.mjs')")
  }
  if(name==='compare'){
    edit("join(import.meta.dirname,'RESULTS.md')","join(import.meta.dirname,'../backlog/RESULTS.md')")
    code=code.replaceAll('early-mac-study-01','backlog-mac-study-01')
      .replaceAll('early-linux-study-01','backlog-linux-study-01')
      .replaceAll('Early write','Queue-aware write').replaceAll('Early vs Node','Queue-aware vs Node')
      .replace('What changes when the worker starts the reply?','Does deferring a write when work is queued help?')
  }
  return code.replaceAll('early-write','backlog')
}
const patches=new Map(['apply','build','native-test','check','design','compare'].map(name=>
  [pathToFileURL(join(base,name+'.mjs')).href,name]))
registerHooks({
  load(url,context,next){
    const result=next(url,context)
    const name=patches.get(url)
    if(!name)return result
    assert.equal(result.format,'module')
    return {...result,source:change(name,Buffer.from(result.source).toString('utf8'))}
  }
})

const job=process.argv[2]
assert(['build','native-test','check','mac','linux','compare'].includes(job))
const main=join(base,job+'.mjs')
process.argv.splice(1,2,main)
await import(pathToFileURL(main))
