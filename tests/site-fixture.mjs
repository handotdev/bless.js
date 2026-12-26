import { appendFileSync, cpSync } from 'node:fs'
import { join } from 'node:path'
import { chapters, benchmarkPage, changelog } from '../examples/docs/lib/contents.ts'
import { studies } from '../examples/docs/lib/studies.ts'
import { root } from './support.mjs'

const fixed = ['/','/example','/listen',benchmarkPage.path,changelog.path]
const guides = chapters.map(chapter=>chapter.path)
const history = studies.map(study=>study.path)
export const paths = [...fixed,...guides,...history]

// Copy only website inputs into the disposable SDK project. Enable mixed
// rendering there without changing the production site's dependency pin.
export function site(app) {
  for (const part of ['app','lib','public','tsconfig.json'])
    cpSync(join(root,'examples/docs',part),join(app,part),{recursive:true})
  function enable(pattern,params) {
    const file=join(app,'app',pattern,'page.tsx')
    const list=params ? 'export function generateStaticParams(){return '+JSON.stringify(params)+'}\n' : ''
    appendFileSync(file,'\nexport const prerender = true\n'+list)
  }
  for (const path of fixed) enable(path)
  enable('/[guide]',guides.map(path=>({guide:path.slice(1)})))
  enable('/benchmarks/[study]',history.map(path=>({study:path.split('/').at(-1)})))
}
