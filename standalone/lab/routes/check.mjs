// Build a plain Blood program with the two searches side by side. Test it
// against independently resolved browser routes before linking a server.
import { macCompiler } from '../../../native/toolchain.mjs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {root,evidence,area,stamp,digest,make,text,save,print,json,label,replay,recording} from '../../vessel/shared.mjs'
import {local,original,indexCode,library} from './transform.mjs'
import {suites,vectors} from './vectors.mjs'

const receipt=tag=>join(evidence,'routes',label(tag)+'.json')
function collect(tag){
  const dir=make(join(area,'index',label(tag)))
  const blood=macCompiler
  const env={PATH:'/usr/bin:/bin:/usr/sbin:/sbin',HOME:join(root,'.work/blood/home'),
    LANG:'en_US.UTF-8',BLOOD_CPU:'generic',BLOOD_CALLS:'0',MACOSX_DEPLOYMENT_TARGET:'15.0'}
  const {source,log}=recording()
  for(const f of [blood,original,indexCode,import.meta.filename,local('transform.mjs'),local('vectors.mjs'),
    local('index_tests.blood'),local('verify.blood'),join(root,'packages/blessjs/src/match.mjs')])log(f)
  const r={tag,source,started:stamp(),commands:[],cases:[]}
  save(join(dir,'package.blood'),'Package { name: "bless" }\n')
  save(join(dir,'src/routes.blood'),library())
  save(join(dir,'src/routes_tests.blood'),text(local('index_tests.blood')))
  save(join(dir,'src/verify.blood'),text(local('verify.blood')))
  const binary=join(dir,'verify')
  for(const argv of [['test'],['check'],['lint'],['build','bless.main','-o','verify']]){
    const result=execFileSync(blood,argv,{cwd:dir,env,timeout:120000,encoding:'utf8'})
    r.commands.push({argv,result:result.replaceAll(dir,'<test>').replaceAll(root,'<workspace>').trim()})
    console.log(argv.join(' '),result.trim().slice(-300))
  }
  r.program=digest(binary)
  for(const spec of suites){
    const {manifest,queries,proof}=vectors(spec)
    const base=make(join(dir,proof.name))
    save(join(base,'routes.tsv'),manifest)
    save(join(base,'paths.tsv'),queries)
    const actual=execFileSync(binary,[],{cwd:base,env:{PATH:''},timeout:60000,encoding:'utf8'}).trim()
    assert.equal(actual,'passed '+proof.total)
    console.log(proof.name,proof.count,'patterns,',actual,'requests,',proof.hits,'hits')
    r.cases.push({...proof,actual})
  }
  r.ended=stamp()
  save(receipt(tag),print(r))
}
export function audit(tag){
  const r=json(receipt(tag))
  assert.equal(r.tag,tag)
  replay(r.source)
  assert(r.started<r.ended)
  assert.match(r.program,/^[a-f0-9]{64}$/)
  assert.deepEqual(r.commands.map(c=>c.argv),[['test'],['check'],['lint'],['build','bless.main','-o','verify']])
  assert.match(r.commands[0].result,/passed=5 failed=0 skipped=0 refused=0/)
  assert.equal(r.cases.length,suites.length)
  let checked=0
  for(const [i,arm] of suites.entries()){
    const {proof}=vectors(arm)
    assert.deepEqual(r.cases[i],{...proof,actual:'passed '+proof.total})
    assert(proof.hits>0&&proof.misses>0)
    checked+=proof.total
  }
  console.log('Verified',checked,'decisions against the original server and browser matcher.',digest(receipt(tag)))
  return r
}
if(process.argv[1]===import.meta.filename){
  const [tag,mode]=process.argv.slice(2)
  if(!mode)collect(tag)
  else assert.equal(mode,'--check')
  audit(tag)
}
