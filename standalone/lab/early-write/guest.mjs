// Identical tests on each platform, with no package lookup by the app.
import {execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
const [base]=process.argv.slice(2)
const run=(file,...args)=>execFileSync(process.execPath,[join(import.meta.dirname,file+'.mjs'),...args],{
  timeout:100000,stdio:['ignore','pipe','inherit'],encoding:'utf8'})
const exe=join(base,'early')
const flow={}
for(const mode of ['release','early']){
  console.error('Checking disconnects, ordered pipelining and full binary replies',mode)
  flow[mode]=JSON.parse(run('flow',join(base,mode),mode))
}
const checks={}
for(const name of ['lifecycle','cache','transport']){
  console.error('Regression tests',name)
  const file=name+'.json'
  run(name,'--binary='+exe,'--out='+file)
  checks[name]=JSON.parse(readFileSync(file))
}
console.error('Checking shutdown')
const stop=JSON.parse(run('shutdown-client',exe,'all','2'))
console.log(JSON.stringify({flow,checks,stop}))
