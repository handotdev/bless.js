import { readFile } from "node:fs/promises"
import { useId, useRef, useState } from "react"
import { Link, type PageProps } from "blessjs"
import { Code, CopyButton } from "./code"
import { Icon, Star } from "./icons"
import Player, { load as loadRecords } from "./example/page"
import { metrics } from "./performance"

const description = "Next.js-style file routing with an ultra-fast runtime written in Blood."
const agentPrompt = "Create and run a new Bless app using https://blessjs.com/docs"
const terminalCommand = "npx --yes https://blessjs.com/create-bless-0.1.0-alpha.1.tgz my-app"

export async function load() {
  // Only this public demonstration is meant to be read as source.
  const source = await readFile("app/example/page.tsx", "utf8")
  return { source: source.trimEnd(), catalog: loadRecords(), metrics }
}

function Highlights() {
  return <section className="features" aria-label="Why Bless">
    <a className="feature" href="#example">
      <Icon name="code" size={26} weight={1.55}/>
      <h2>Write React.</h2>
      <p>A page is just a React component. Use hooks and event handlers without adding <code>"use client"</code>.</p>
    </a>
    <Link className="feature" href="/docs#runtime">
      <Icon name="bolt" size={26} weight={1.55}/>
      <h2>Run on Blood.</h2>
      <p>Blood routes the request in native code. React renders the page in the same process.</p>
    </Link>
    <Link className="feature" href="/docs#standalone">
      <Icon name="layers" size={26} weight={1.55}/>
      <h2>Ship one file.</h2>
      <p>Pack your app, assets, and runtime into one executable. Run it on a server without installing Node.js.</p>
    </Link>
  </section>
}

function QuickStart({terminal, setTerminal}: {terminal: boolean, setTerminal: (value: boolean) => void}) {
  const id = useId()
  const content = useRef<HTMLElement>(null)
  const value = terminal ? terminalCommand : agentPrompt
  return <div className="quick-start">
    <div className="command-modes" role="tablist" aria-label="Create a Bless app"
      onKeyDown={event => {
        if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return
        event.preventDefault()
        const next = event.key === "Home" ? false : event.key === "End" ? true : !terminal
        setTerminal(next)
        event.currentTarget.querySelectorAll("button")[next ? 1 : 0].focus()
      }}>
      <button type="button" role="tab" id={id + "-agent"} aria-controls={id}
        aria-selected={!terminal} tabIndex={terminal ? -1 : 0} onClick={() => setTerminal(false)}>
        <Star size={15}/>Agent
      </button>
      <button type="button" role="tab" id={id + "-terminal"} aria-controls={id}
        aria-selected={terminal} tabIndex={terminal ? 0 : -1} onClick={() => setTerminal(true)}>
        <Icon name="terminal" size={16}/>Terminal
      </button>
    </div>
    <div className="command" role="tabpanel" id={id} aria-labelledby={id + (terminal ? "-terminal" : "-agent")}>
      <div className="command-body">
        <code aria-hidden={terminal} ref={terminal ? null : content}>{agentPrompt}</code>
        <code aria-hidden={!terminal} ref={terminal ? content : null}>{terminalCommand}</code>
      </div>
      <CopyButton key={value} value={value} content={content}
        label={terminal ? "terminal command" : "agent prompt"}/>
    </div>
    <Link className="docs-link" href="/docs">Read the docs <Icon name="arrow" size={16}/></Link>
  </div>
}

function Benchmarks({data}: {data: typeof metrics}) {
  const [selected, select] = useState(0)
  const metric = data[selected]
  const max = Math.max(...metric.numbers)
  return <section className="section benchmarks" id="benchmarks">
    <div className="section-name"><Star size={16}/>Alpha benchmarks</div>
    <h2 className="display">How fast <em>is it?</em></h2>
    <p className="summary">We tested the same 100-page catalog on an Apple M4 Pro. Results show the median of five runs, or 50 saves per engine for edit to paint.</p>
    <div className="bench-grid">
      <div className="choices" role="group" aria-label="Choose a benchmark">
        {data.map((item, i) =>
          <button key={item.key} aria-pressed={selected === i} onClick={() => select(i)}>{item.label}<Icon name="arrow"/></button>)}
      </div>
      <div className="result" aria-live="polite">
        <p>{metric.description}</p>
        {["Bless · Blood", "Next.js 16.5.3"].map((engine, i) =>
          <div className="row" key={engine}>
            <div>{engine} <span>{metric.numbers[i]} {metric.unit}</span></div>
            <div className="track"><div style={{width: metric.numbers[i] / max * 100 + "%"}}/></div>
          </div>)}
        <div className="legend"><span>Local measurements · Lower is better</span><a href="/benchmarks.json" download>Trial data <Icon name="download" size={14}/></a></div>
      </div>
    </div>
  </section>
}

export default function Home({ data }: PageProps<typeof load>) {
  const [terminal, setTerminal] = useState(false)
  const quickStart = <QuickStart terminal={terminal} setTerminal={setTerminal}/>
  return <div className="container">
    <title>Bless — The fastest React framework</title>
    <meta name="description" content={description}/>
    <section className="hero">
      <div className="intro">
        <h1>The <em>fastest</em> <br/>React framework</h1>
        <p>{description}</p>
        {quickStart}
      </div>
      <div className="art">
        <img src="/angel.webp" alt="" width="1327" height="1185" fetchPriority="high"/>
      </div>
    </section>
    <Highlights/>
    <Benchmarks data={data.metrics}/>
    <section className="section" id="example">
      <div className="section-name"><Star size={16}/>Live example</div>
      <h2 className="display">A loader and a <em>hook.</em></h2>
      <p className="summary">The server sends four records. Pick the next one in the browser without another data request.</p>
      <div className="spread">
        <Code file="app/example/page.tsx" value={data.source}/>
        <div className="preview">
          <div className="panel-title"><span><i/>Preview</span><Link href="/example">Open page <Icon name="out" size={14}/></Link></div>
          <Player data={data.catalog}/>
        </div>
      </div>
      <a className="small-link download-example" href="/record-picker.zip" download><Icon name="download" size={16}/>Download example with artwork</a>
    </section>
    <section className="closing">
      <Star size={39}/>
      <h2 className="display">Build with <em>Bless.</em></h2>
      {quickStart}
    </section>
  </div>
}
