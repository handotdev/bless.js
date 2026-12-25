import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { copyFileSync, cpSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { digest, root, text } from '../../../tests/support.mjs'

const hash = value => createHash('sha256').update(value).digest('hex')
const counter=`import { useState } from "react"

function Counter({ start }: { start: number }) {
  const [n, set] = useState(start)
  return <button onClick={() => set(n + 1)}>Count {n}</button>
}

`

// The same TypeScript query body, JSX, counter, SQLite modules and native
// form endpoint run in each app. Only the framework entry points change.
export function recordSource(app,variant,next=false) {
  assert(['form','control'].includes(variant))
  const control=variant==='control'
  cpSync(join(import.meta.dirname,'dynamic'),join(app,'app'),{recursive:true})
  mkdirSync(join(app,'lib'),{recursive:true})
  const sources=['app/page.tsx','app/pick/route.ts']
  for(const name of ['seed.server.ts','catalog.server.ts']) {
    copyFileSync(join(root,'examples/shop/lib',name),join(app,'lib',name))
    sources.push('lib/'+name)
  }
  const file=join(app,'app/page.tsx')
  let code=text(file)
  if (control) code=code.replace('    <form','    <aside><Counter start={data.count}/></aside>\n    <form')
  const start=code.indexOf('  const record =')
  const boundary='export default function Page({ data }: PageProps<typeof load>) {\n'
  const middle=code.indexOf(boundary)
  assert(start>0 && middle>start)
  const query=code.slice(start,middle)
  const view=code.slice(middle+boundary.length)
  if (next) {
    writeFileSync(join(app,'app/layout.tsx'),[
      'import type { ReactNode } from "react"',
      'export default function Layout({children}:{children:ReactNode}) {',
      '  return <html lang="en"><body>{children}</body></html>',
      '}',''
    ].join('\n'))
    if (control)
      writeFileSync(join(app,'app/counter.tsx'),'"use client"\n'+counter.replace('function Counter','export default function Counter'))
    // The loader reads only the Cookie header. The POST handler receives
    // the real Request in both frameworks, including its original URL.
    code=[
      'import { headers } from "next/headers"',
      'import { findRecord, readPicks } from "../lib/catalog.server"',
      control?'import Counter from "./counter"':'',
      'function load(request: Request) {',query,
      'export default async function Page() {',
      '  const cookie = (await headers()).get("cookie")',
      '  const data = load(new Request("http://localhost/", {headers:cookie?{cookie}:{}}))',
      view
    ].join('\n')
  } else if (control) code=counter+code
  writeFileSync(file,code)
  const pin=names=>hash(names.map(name=>name+'\0'+digest(join(app,name))).join('\0'))
  return {
    source:pin(sources),
    shared:hash([query,view,control?counter:'',pin(sources.slice(1))].join('\0'))
  }
}
