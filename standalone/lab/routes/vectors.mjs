// Browser router is an independent oracle for the selected pattern.
// The Blood test also executes the original native search on every path.
import {router,pathname} from '../../../packages/blessjs/src/match.mjs'
import {hash} from '../../vessel/shared.mjs'
export const suites=[
  ['tiny',5,700],['boundary',11,700],['threshold',12,700],['uniform',96,3000],
  ['overlap',499,6000],['language',1000,6500],['mixed',1000,7000],['long',48,800]
]
const parts=['en','es','日本語','alpha','naïve','clay','a+b','2026','New York','%2F','📦','x']
function fixture(name,count){
  const input=[['home','page','/'],['featured','page','/en/records/new'],['file','public','/tokens/cover.svg']]
  for(let i=0;i<count;i++){
    const id='d'+i
    const a='s'+Math.floor(i/11),b='t'+(i%11)
    let pattern
    if(name==='uniform')pattern='/catalog/category'+i+'/item/[id]'
    else if(name==='language')pattern='/[lang]/store/[team]/dept'+i+'/[product]'
    else if(name==='long')pattern='/[user]'+'/a'.repeat(32)+'/n'+i+'/[group]/[id]'
    else if(name==='overlap')pattern=[
      '/[lang]/'+a+'/[name]/'+b,'/en/'+a+'/[user]/[slug]','/[lang]/'+a+'/[user]/[page]',
      '/[region]/'+a+'/en/[tag]','/[lang]/[name]/'+b+'/[last]','/'+a+'/[org]/[id]/'+b
    ][i%6]
    else pattern=[
      '/[org]/records/s'+i,'/teams/[team]/s'+i+'/[doc]','/s'+i+'/[name]',
      '/[lang]/api/s'+i+'/status','/[lang]/'+a+'/'+b+'/[slug]/edit',
      '/r/s'+i+'/x/[tag]/notes','/r/s'+i+'/[tag]','/s'+i+'/user/[handle]/info',
      '/archive/[year]/'+a+'/[month]/'+b,'/[tenant]/[label]/s'+i+'/[id]'
    ][i%10]
    input.push([id,i%3?'page':'api',pattern])
  }
  return input.map(([id,kind,pattern])=>({id,kind,pattern}))
}
export function vectors([name,count,total]){
  const routes=fixture(name,count)
  const paths=['/','/?a=x','/en/records/new','/en/records/new/','/tokens/cover.svg',
    '/_bless','/_bless/dev','/_bless/a.js','/a/b/..','/x/%2f','/x/%ff','/x/%','/x//x','/x/%00','/x/%5C']
  const match=router(routes)
  let state=897
  const random=n=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return Math.floor(state*n/4294967296)}
  for(let i=0;paths.length<total;i++){
    const rule=routes[3+(i<count?i:random(count))]
    let target=rule.pattern.replace(/\[\w+\]/g,()=>encodeURIComponent(parts[random(parts.length)]))
    if(i>=count)switch(i%9){
      case 0:target+='/missing';break
      case 1:target=target.slice(0,target.lastIndexOf('/'));break
      case 2:target+='/';break
      case 3:target=target.replace(/s(\d+)/,'%73$1');break
      case 4:target=target.replace(/\/[^/]+\//,'/xyz/');break
      case 5:target=target.replace(/\/[^/]+\//,'/en/');break
      case 6:target=target.replace(/\/[^/]+$/,'/%C3%A9');break
      case 7:target=target.replace(/\/[^/]+$/,'/%2F');break
      case 8:target=target.replace(/\/[^/]+$/,'/%252F');break
    }
    paths.push(target+'?key='+i)
  }
  const selected=new Set()
  let hits=0
  const manifest=routes.map(r=>[r.id,r.kind,r.pattern].join('\t')).join('\n')+'\n'
  const queries=paths.map(target=>{
    const path=pathname(target)
    const id=path&&match(path)?.route.id
    if(id){hits++;selected.add(id)}
    return target+'\t'+(id||'-')
  }).join('\n')+'\n'
  return {manifest,queries,proof:{name,count,total,hits,misses:total-hits,winners:selected.size,
    manifest:hash(manifest),queries:hash(queries)}}
}
