import { Page, Search } from "../site"
import { Link, type LoadContext, type PageProps } from "blessjs"
import { guide } from "../../lib/guides.server"
import { chapters } from "../../lib/contents"
import { Listing } from "../ui"
import { Trials, ResultsTable } from "../trials"

export async function load({params}:LoadContext<"guide">) {
  return guide("/"+params.guide)
}

function prose(line:string) {
  // Guide prose supports inline code, section anchors and HTTPS links.
  return line.split(/(`[^`]+`|\[[^\]]+\]\((?:#|https:\/\/)[^)]+\))/g).map((part,i)=>{
    if (i%2===0) return part
    if (part.startsWith("`")) return <code key={i}>{part.slice(1,-1)}</code>
    const end = part.indexOf("](")
    return <a key={i} href={part.slice(end+2,-1)}>{part.slice(1,end)}</a>
  })
}

export default function Chapter({data}:PageProps<typeof load>) {
  const next = chapters[data.index+1]
  return <Page><div className="guideBar"><Link href="/start">Guide</Link><Search/></div><main className="wrap manual">
    <title>{data.title+" · Vessel"}</title>
    <meta name="description" content={data.hint}/>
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
      <h1>{data.title}</h1>
      <p className="lead">{data.hint}</p>
      {data.sections.map(s=><section id={s.id} key={s.id}>
        <h2>{s.title}</h2>
        {s.text.map(p=><p key={p}>{prose(p)}</p>)}
        {s.examples?.map(example=><Listing key={example.file} {...example}/>)}
        {s.after && <p>{prose(s.after)}</p>}
        {data.trials && s.table && <ResultsTable data={data.trials} workload={s.table}/>}
        {data.trials && s.explorer && <Trials data={data.trials}/>}
        {data.trials && s.download && <p><a href="/benchmarks.json" download>Download the measurements and round data (JSON)</a></p>}
      </section>)}
      <Link href={next?.path??"/"} className="next">
        <div><span className="eyebrow">{next?"Up next":"Return to"}</span><strong>{next?.title??"Vessel home"}</strong></div>
        <span aria-hidden="true">→</span>
      </Link>
    </article>
    <nav className="outline" aria-label="On this page"><span className="eyebrow">On this page</span>
      {data.sections.map(s=><a key={s.id} href={"#"+s.id}>{s.title}</a>)}
    </nav>
  </main></Page>
}
