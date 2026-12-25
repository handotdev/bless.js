import { Fragment, useState } from "react"
import { Page } from "../site"
import { PageNavigation } from "../page-navigation"
import { Metadata } from "../metadata"
import type { LoadContext, PageProps } from "vessel-react"
import { guide } from "../../lib/guides.server"
import { adjacentGuides } from "../../lib/contents"
import { GuideNavigation } from "../guide-navigation"
import { Listing } from "../ui"
import { MigrationPrompt } from "../migration-prompt"
import { prose } from "../prose"

export async function load({params, request}:LoadContext<"guide">) {
  if (params.guide === "docs") throw new Response(null, {status:308, headers:{Location:"/start"}})
  if (params.guide === "from-next") {
    const location = "/migration" + new URL(request.url).search + "#nextjs"
    throw new Response(null, {status:308, headers:{Location:location}})
  }
  return guide("/"+params.guide)
}

// Fragments from old /docs bookmarks survive the HTTP redirect, but never
// reach the server. Send cross-chapter links to their section before paint.
const bookmarks = `{
  const target = {
    "#routes": "/routing",
    "#loaders": "/data#loaders",
    "#runtime": "/deployment#part-2",
    "#debugging": "/debugging",
    "#standalone": "/deployment#part-4"
  }[location.hash]
  if (target) {
    const url = new URL(target, location.origin)
    url.search = location.search
    location.replace(url)
  }
}`

export default function Chapter({data}:PageProps<typeof load>) {
  const [node, setNode] = useState(false)
  const { previous, next } = adjacentGuides(data.index)
  return <Page current="documentation"><main className="wrap manual">
    <Metadata path={data.path} title={data.title} description={data.hint}/>
    <link rel="alternate" type="text/markdown" href={data.path + ".md"}/>
    {data.path==="/start" && <script>{bookmarks}</script>}
    <GuideNavigation key={data.path} path={data.path} sections={data.sections}/>
    <article>
      <div className="guideTitle">
        <h1 id={data.path==="/start"?"start":undefined}>{data.title}</h1>
        <a href={data.path+".md"} type="text/markdown"
          aria-label={data.path==="/start" ? "Agent guide for Quick start" : "Read "+data.title+" as Markdown"}>
          <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round">
            <path d="M3 1.5h6l4 4v9H3zM9 1.5v4h4M5.5 8h5m-5 3h5"/>
          </svg>
          {data.path==="/start" ? "Agent guide" : "Markdown"}
        </a>
      </div>
      <p className="lead">{data.hint}</p>
      {data.sections.map(s=><section id={s.id} key={s.id} className={s.divider ? "divider" : undefined}>
        <h2 id={s.anchor}>{s.title}</h2>
        {s.text.map(p=><p key={p}>{prose(p)}</p>)}
        {s.topics?.map(topic=><Fragment key={topic.id}>
          <h3 id={topic.id}>{topic.title}</h3>
          {topic.text.map(p=><p key={p}>{prose(p)}</p>)}
        </Fragment>)}
        {s.prompt && <MigrationPrompt prompt={s.prompt} followUp={s.id==="continue"}/>}
        {s.comparison && <table className="comparison" aria-label={s.comparison.label}>
          <thead><tr>{s.comparison.headings.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{s.comparison.rows.map(([label,...values])=><tr key={label}>
            <th scope="row">{label}</th>
            {values.map((value,i)=><td key={i}>{value}</td>)}
          </tr>)}</tbody>
        </table>}
        {s.paths && <dl>{s.paths.map(([file,url])=><div key={file}><dt>{file}</dt><dd>{url}</dd></div>)}</dl>}
        {s.examples?.map(example=><Listing key={example.file} {...example}
          source={example.source+(node && example.engine?" -- --engine node":"")}>
          {example.engine ? <div className="engines" role="group" aria-label={s.title+" server"}>
            {["Default", "Node.js"].map((name,i)=><button key={name} type="button"
              aria-pressed={node===Boolean(i)} onClick={()=>setNode(Boolean(i))}>{name}</button>)}
          </div> : null}
        </Listing>)}
        {s.after && <p>{prose(s.after)}</p>}
        {s.id==="part-1" && data.path==="/start" && <p className="engineHelp" aria-live="polite">{node
          ? "The production preview below will use Node.js too."
          : "If the default server is unavailable, select Node.js above."}</p>}
      </section>)}
      <PageNavigation
        back={previous ? {...previous, label:"Previous"} : {path:"/", title:"Vessel home", label:"Back to"}}
        next={next ? {...next, label:"Next"} : {path:"/", title:"Vessel home", label:"Return to"}}
      />
    </article>
  </main></Page>
}
