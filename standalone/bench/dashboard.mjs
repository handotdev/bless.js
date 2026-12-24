// Render a portable, self-contained HTML view using the licensed type
// from this project's landing snapshot. No CDN, network reads or telemetry.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {root,json} from '../../tests/support.mjs'

export function dashboard(report){
  const dir=join(root,'standalone/artifacts/input-landing/public/type')
  const brand=join(root,'standalone/brand')
  const fonts=[['Sora','sora','100 800'],['DM','dm-sans','100 1000'],['Plex','ibm-plex-mono','500']]
  const declarations=fonts.map(([name,file,weight])=>{
    const data=readFileSync(join(file==='sora'?brand:dir,file+'.woff2')).toString('base64')
    return '@font-face{font-family:'+name+';font-weight:'+weight+';src:url(data:font/woff2;base64,'+data+') format("woff2");font-display:swap}'
  }).join('\n')
  const license=['sora','dm-sans','ibm-plex-mono'].map(f=>readFileSync(join(f==='sora'?brand:dir,f+'-LICENSE.txt'),'utf8'))
    .join('\n\n').replaceAll('&','&amp;').replaceAll('<','&lt;')
  const {machine,totals,versions,rows,cold,builds,processes,edits,soaks,chrome,ratios,suites}=report
  const data={cpu:machine.cpu,mac:machine.macOS,node:machine.node,blood:machine.standalone.blood,vm:machine.standalone.js,
    react:versions.react,next:versions.next,bundled:versions.bundledReact,chrome,totals,rows,cold,builds,processes,edits,ratios,
    labels:Object.fromEntries(Object.entries(suites).map(([n,s])=>[n,s.label])),
    sizes:report.sizes,study:report.experiments.engines,
    busy:Object.fromEntries(Object.entries(suites).map(([n,s])=>[n,s.busyPercent?.median])),
    soaks:soaks.map(r=>{
      const source=json(join(root,'standalone/evidence',r.path))
      const series=source.process.slice(0,-1).map(({elapsedMs,rssMiB,fds})=>[Math.round(elapsedMs),rssMiB,fds])
      return {...r,series}
    })}
  const view=readFileSync(join(import.meta.dirname,'dashboard.html.in'),'utf8')
  return view.replace('@@MARK@@',()=>readFileSync(join(brand,'mark.svg'),'utf8').trim()).replace('@@CSS@@',()=>declarations).replace('@@NOTICE@@',()=>license)
    .replace('@@REPORT@@',()=>JSON.stringify(data).replaceAll('<','\\u003c'))
}
