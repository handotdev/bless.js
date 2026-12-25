import { Fragment, useEffect, useRef, useState } from "react"
import { Page } from "../site"
import { PageNavigation } from "../page-navigation"
import { Metadata } from "../metadata"
import { Link, type LoadContext, type PageProps } from "vessel-react"
import { guide } from "../../lib/guides.server"
import { chapters } from "../../lib/contents"
import { Listing } from "../ui"
import { MigrationPrompt } from "../migration-prompt"
import { Trials, ResultsTable, Delivery } from "../trials"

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

function prose(line:string) {
  return line.split(/(`[^`]+`|\[[^\]]+\]\((?:#|\/(?!\/)|https:\/\/)[^)]+\))/g).map((part,i)=>{
    if (i%2===0) return part
    if (part.startsWith("`")) return <code key={i}>{part.slice(1,-1)}</code>
    const end = part.indexOf("](")
    const href = part.slice(end+2,-1)
    const label = part.slice(1,end)
    if (href.endsWith(".zip")) return <a key={i} href={href} download>{label}</a>
    if (href.endsWith(".md")) return <a key={i} href={href}>{label}</a>
    if (href.startsWith("/")) return <Link key={i} href={href}>{label}</Link>
    return <a key={i} href={href}>{label}</a>
  })
}

function Outline({sections}:{sections:{id:string, title:string}[]}) {
  const [active, setActive] = useState(sections[0].id)
  const nav = useRef<HTMLElement>(null)
  useEffect(() => {
    const targets = sections.map(({id}) => document.getElementById(id)!)
    let frame = 0
    function update() {
      frame = 0
      if (!nav.current?.offsetWidth) return
      const line = Math.min(160, window.innerHeight / 5)
      let current = targets[0]
      for (const section of targets) {
        if (section.getBoundingClientRect().top > line) break
        current = section
      }
      // Short final sections cannot always reach the reading line. On tall
      // screens more than one anchor may land at the same end position.
      if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1) {
        const linked = targets.find(section => "#" + section.id === location.hash)
        if (linked && linked.getBoundingClientRect().top >= 0) current = linked
        else if (window.scrollY > 0) current = targets[targets.length - 1]
      }
      setActive(current.id)
    }
    function schedule() {
      if (!frame) frame = requestAnimationFrame(update)
    }
    const resize = new ResizeObserver(schedule)
    targets.forEach(section => resize.observe(section))
    window.addEventListener("scroll", schedule, {passive:true})
    window.addEventListener("resize", schedule)
    window.addEventListener("hashchange", schedule)
    update()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      window.removeEventListener("scroll", schedule)
      window.removeEventListener("resize", schedule)
      window.removeEventListener("hashchange", schedule)
    }
  }, [sections])
  return <nav ref={nav} className="outline" aria-label="On this page">
    <span className="eyebrow">On this page</span>
    {sections.map(s=><a key={s.id} href={"#"+s.id} aria-current={active===s.id?"location":undefined}>{s.title}</a>)}
  </nav>
}

export default function Chapter({data}:PageProps<typeof load>) {
  const [node, setNode] = useState(false)
  const previous = chapters[data.index-1]
  const next = chapters[data.index+1]
  return <Page current="documentation"><main className="wrap manual">
    <Metadata path={data.path} title={data.title} description={data.hint}/>
    {(data.path==="/start" || data.path==="/migration") && <link rel="alternate" type="text/markdown" href={data.path + ".md"}/>}
    {data.path==="/start" && <script>{bookmarks}</script>}
    <aside>
      <nav aria-label="Guide">
        <span className="eyebrow">Guide</span>
        {chapters.map((c,i)=><Link key={c.path} href={c.path} aria-current={c.path===data.path?"page":undefined}>
          <span>{String(i+1).padStart(2,"0")}</span>{c.title}
        </Link>)}
      </nav>
    </aside>
    <article>
      <div className="byline eyebrow"><i/> Guide / {String(data.index+1).padStart(2,"0")}</div>
      <h1 id={data.path==="/start"?"start":undefined}>{data.title}</h1>
      <p className="lead">{data.hint}</p>
      {data.sections.map(s=><section id={s.id} key={s.id}>
        <h2 id={s.anchor}>{s.title}</h2>
        {s.text.map(p=><p key={p}>{prose(p)}</p>)}
        {s.topics?.map(topic=><Fragment key={topic.id}>
          <h3 id={topic.id}>{topic.title}</h3>
          {topic.text.map(p=><p key={p}>{prose(p)}</p>)}
        </Fragment>)}
        {s.prompt && <MigrationPrompt prompt={s.prompt} followUp={s.id==="continue"}/>}
        {s.comparison && <table className="comparison" aria-label="Routing support by build">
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
            {["Blood", "Node.js"].map((name,i)=><button key={name} type="button"
              aria-pressed={node===Boolean(i)} onClick={()=>setNode(Boolean(i))}>{name}</button>)}
          </div> : null}
        </Listing>)}
        {s.showEngineHint && <p aria-live="polite">{node
          ? "Node.js handles HTTP and renders React. Choose this option if Blood is unavailable on your machine."
          : "Blood handles HTTP by default on Apple silicon Macs and glibc Linux on ARM64 or x64. Node.js renders React."}</p>}
        {data.trials && s.study && <Delivery study={s.study} release={data.trials.release}/>}
        {s.after && <p>{prose(s.after)}</p>}
        {data.trials && s.table && <ResultsTable data={data.trials} workload={s.table}/>}
        {data.trials && s.explorer && <Trials data={data.trials}/>}
        {data.trials && s.download && <p><a href="/benchmarks.json" download>Download the measurements and round data (JSON)</a></p>}
      </section>)}
      <PageNavigation
        back={previous ? {...previous, label:"Previous"} : {path:"/", title:"Vessel home", label:"Back to"}}
        next={next ? {...next, label:"Next"} : {path:"/", title:"Vessel home", label:"Return to"}}
      />
    </article>
    <Outline sections={data.sections}/>
  </main></Page>
}
