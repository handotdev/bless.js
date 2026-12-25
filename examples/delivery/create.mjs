import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here=import.meta.dirname

// Keep the working shelf example usable on its own. Reuse the exact loader,
// action and row in the mixed application, with just one shared stylesheet.
export function createDemo(dir,sdk='blessjs') {
  if (!['blessjs','vessel-react','vesseljs'].includes(sdk)) throw Error('Unknown Vessel package.')
  if (existsSync(dir)) throw Error('Choose a new directory for the listening shelf.')
  mkdirSync(dir,{recursive:true})
  copyFileSync(join(here,'../shelf/tsconfig.json'),join(dir,'tsconfig.json'))
  copyFileSync(join(here,'vessel.config.json'),join(dir,'vessel.config.json'))
  cpSync(join(here,'app'),join(dir,'app'),{recursive:true})
  copyFileSync(join(here,'../shelf/app/record-row.tsx'),join(dir,'app/record-row.tsx'))
  const shelf=readFileSync(join(here,'../shelf/app/page.tsx'),'utf8')
  writeFileSync(join(dir,'app/page.tsx'),shelf.replace('import "./style.css"\n',''))
  for(const file of ['page.tsx','search/page.tsx']) {
    const path=join(dir,'app',file)
    writeFileSync(path,readFileSync(path,'utf8').replaceAll('from "blessjs"','from "'+sdk+'"'))
  }
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const out=resolve(process.argv[2] ?? '.work/listening-shelf')
  createDemo(out)
  console.log('Created '+out)
}
