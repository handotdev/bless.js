// Keep the shared validation and timing code. Adapt only the paths and
// expected slugs for this fixture, in a disposable copy of each module.
import {join,dirname,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {root,save,text,hash,replace,digest} from '../../vessel/shared.mjs'

export const pages=1000
export const sets=pages-3
export function programs(){
  const specs={
    http:'bench/http.mjs',
    checks:'standalone/bench/trials.mjs',
    verify:'standalone/frameworks/test-app.mjs',
    collect:'standalone/frameworks/collect.mjs',
    jobs:'standalone/frameworks/trials.mjs',
    workers:'standalone/frameworks/clients.mjs'
  }
  const paths=Object.fromEntries(Object.entries(specs).map(([key,p])=>[key,join(root,p)]))
  const sources=Object.fromEntries(Object.entries(paths).map(([name,p])=>[name,text(p)]))
  const change=(k,a,b)=>{sources[k]=replace(sources[k],a,b)}
  change('http','path: fixedPath, verify = validate','path: fixedPath, verify = validate, driver = 0')
  change('http','    const slug = workload === "miss"',[
    '    const route = workload === "ssr" ? "r"+String(1+(index*97+driver*251)%'+sets+').padStart(4,"0") : ""',
    '    const region = ["ca","jp","de","sg"][(index+driver)%4]',
    '    const slug = route ? region+"-"+route+"-blue-hour" : workload === "miss"'
  ].join('\n'))
  change('http','(workload === "ssr" ? "/records/" : "/archive/") + slug',
    'route ? "/sets/"+region+"/"+route+"/blue-hour" : "/archive/"+slug')
  change('workers','const settings={...options,concurrency:','const settings={...options,driver:i,concurrency:')
  change('checks',"await check('/sets/'+name,'ssr',name)",
    "await check('/sets/za/'+name+'/preflight','ssr','za-'+name+'-preflight')")
  const original=Object.fromEntries(Object.values(specs).map(p=>[p,digest(join(root,p))]))
  const transformed=Object.fromEntries(Object.entries(sources).map(([name,s])=>[specs[name],hash(s)]))
  return {paths,sources,original,transformed}
}
export async function program(base){
  const {paths,sources}=programs()
  for(const [key,src] of Object.entries(sources)){
    const from=dirname(paths[key])
    const code=src.replace(/from (['"])([.][^'"]+)\1/g,(_,q,relative)=>{
      const abs=resolve(from,relative)
      const next=Object.keys(paths).find(k=>paths[k]===abs)
      const url=next?'./'+next+'.mjs':pathToFileURL(abs).href
      return 'from '+JSON.stringify(url)
    }).replaceAll('import.meta.dirname',JSON.stringify(from))
    save(join(base,key+'.mjs'),code)
  }
  return import(pathToFileURL(join(base,'jobs.mjs')))
}
