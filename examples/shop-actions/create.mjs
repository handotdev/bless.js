// Keep the published performance fixture intact. Build a second app with its
// original twelve records, artwork, persistent layout, filtering and navigation.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = import.meta.dirname
const shop = join(here,'../shop')
const read = file => readFileSync(file,'utf8')

export function createShop(dir,{sdk='blessjs',actions=true}={}) {
  if (!['blessjs','vessel-react'].includes(sdk)) throw Error('Unknown SDK.')
  if (existsSync(dir)) throw Error('Choose a new directory for the record shop.')
  mkdirSync(dir,{recursive:true})
  for (const name of ['tsconfig.json','public','lib','app'])
    cpSync(join(shop,name),join(dir,name),{recursive:true,filter:path=>!actions || path!==join(shop,'app/api')})

  function update(file, edits=[], source=join(shop,file)) {
    let code=read(source)
    for (const [before,after] of edits) {
      if (code.split(before).length!==2) throw Error('Review the shop example in '+file)
      code=code.replace(before,()=>after)
    }
    const path=join(dir,file)
    mkdirSync(dirname(path),{recursive:true})
    writeFileSync(path,code.replaceAll('from "blessjs"', 'from "'+sdk+'"'))
  }
  const record='app/records/[slug]/page.tsx'
  for (const file of ['app/shelf.tsx','app/slow/page.tsx','app/broken/page.tsx']) update(file)
  if (!actions) {
    for (const file of ['app/layout.tsx','app/page.tsx','app/saved/page.tsx',record]) update(file)
    return
  }
  update('app/picks.tsx',[],join(here,'picks.tsx'))
  update('lib/change.server.ts',[],join(here,'change.server.ts'))
  update('app/layout.tsx',[
    ['import type { ReactNode }','import type { ReactElement }'],
    ['ReactNode','ReactElement<{ data?: { initial?: string[] }, actionData?: { error: string } }>'],
    ['<ShelfProvider>','<ShelfProvider page={children.props}>'],
    ['      <noscript><p className="frame">You can browse and search here. Enable JavaScript to edit saved picks.</p></noscript>\n','']
  ])
  const cache='export const cache = { seconds: 60 } as const'
  const handler=base=>'export { changePick as action } from "'+base+'lib/change.server"'
  update('app/page.tsx',[
    [cache,handler('../')],
    ['import { listRecords }','import { listRecords, readPicks }'],
    ['records: listRecords(),','records: listRecords(),\n    initial: readPicks(request),']
  ])
  update(record,[
    [cache,handler('../../../')],
    ['import { findRecord }','import { findRecord, readPicks }'],
    ['load({ params }','load({ params, request }'],
    ['return record','return { ...record, initial: readPicks(request) }']
  ])
  update('app/saved/page.tsx',[
    ['export async function load',handler('../../')+'\n\nexport async function load']
  ])
  update('app/shop.css',[
    ['.save, .view-buttons, .search button[type=button], .search kbd, .counter, .genre-picker',
      '.view-buttons, .search button[type=button], .search kbd, .genre-picker'],
    ['.heart { position:', '.pick { display: contents; }\n.pick[aria-busy=true] button { cursor: progress; }\n.heart { position:']
  ])
  writeFileSync(join(dir,'vessel.config.json'),JSON.stringify({maxInitialJsBytes:100000},null,2)+'\n')
}

if (fileURLToPath(import.meta.url)===process.argv[1]) {
  const dir=resolve(process.argv[2] ?? '.work/action-shop')
  createShop(dir)
  console.log('Created the shop in '+dir)
}
