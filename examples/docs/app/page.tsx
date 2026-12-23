import { Link, type PageProps } from "blessjs"
import { chapters, command } from "../lib/contents"
import examples from "../lib/snippets.json"
import figures from "../lib/numbers.json"
import { Copy, Listing, Results } from "./ui"
import Player, { load as records } from "./listen/page"

export async function load() {
  return { example: examples.player, set: await records(), figures }
}

function Print() {
  // A small engraved plate made of nested four-point curves.
  return <svg className="plate" aria-hidden="true" viewBox="-270 -270 540 540" fill="none">
    <defs>
      <path id="curve" d="M0-244C12-72 70-13 244 0C70 13 12 72 0 244C-12 72-70 13-244 0C-70-13-12-72 0-244Z" />
    </defs>
    <g stroke="currentColor" strokeWidth="1.45">
      {Array.from({length:58},(_,n)=>{
        const t=n/57
        const scale=(1-t*.88)
        return <use key={n} href="#curve" transform={`rotate(${6-65*t*t}) scale(${scale})`} strokeWidth={1.4/scale}/>
      })}
    </g>
    <g stroke="currentColor" strokeWidth="1.25">
      {[-219,219].map(x=>[-219,219].map(y=><path key={x+"-"+y} d={`M${x-6} ${y}h12m-6-6v12`}/>))}
    </g>
  </svg>
}

export default function Home({ data }:PageProps<typeof load>) {
  return <main className="wrap">
    <title>Bless · React without the ceremony</title>
    <meta name="description" content="A local React framework for typed pages, server loaders and client navigation. Try it, inspect a request, and repeat the benchmarks."/>
    <section className="hero">
      <div>
        <p className="eyebrow"><i/> A full-stack React framework</p>
        <h1>React without<br/><em>the ceremony.</em></h1>
        <p className="lead">Read from your database and add a hook in the same file. Bless sends the browser your component and its data. The query stays on the server.</p>
        <div className="actions">
          <Link className="primary" href="/start">Get started <span aria-hidden="true">→</span></Link>
          <a className="underline" href="#example">See a working page <span aria-hidden="true">↓</span></a>
        </div>
      </div>
      <div className="print"><Print/></div>
    </section>

    <section className="chapter" id="example">
      <div className="section-head"><h2>One file. <em>Two sides.</em></h2><span className="eyebrow">01 / Live example</span></div>
      <p className="intro">The page below is running right here. Press Next record. React chooses from the four records that <code>load</code> already returned.</p>
      <div className="spread">
        <Listing file="app/listen/page.tsx" source={data.example}/>
        <div className="preview">
          <div className="caption"><span><i/> Live preview</span><Link href="/listen">Open page ↗</Link></div>
          <Player data={data.set}/>
        </div>
      </div>
      <div className="bar">
        <p>In the Bless checkout</p>
        <div className="prompt"><code>{command}</code><Copy value={command} label="Copy create command"/></div>
      </div>
    </section>

    <section className="chapter">
      <div className="section-head"><h2>Under <em>the clock.</em></h2><span className="eyebrow">02 / Measurements</span></div>
      <p className="intro">One interactive record catalog, two Bless listeners and a Next.js App Router control. The two Bless columns share the same production build.</p>
      <Results facts={data.figures}/>
      <Link href="/benchmarks#part-2" className="underline">Explore all five rounds <span aria-hidden="true">→</span></Link>
    </section>
    <section className="chapter">
      <div className="section-head"><h2>The <em>guide.</em></h2><span className="eyebrow">03 / Contents</span></div>
      <nav className="contents" aria-label="Chapters">{chapters.map(c=>
        <Link key={c.path} href={c.path}><div><strong>{c.title}</strong><span>{c.hint}</span></div><span aria-hidden="true">↗</span></Link>
      )}</nav>
    </section>
  </main>
}
