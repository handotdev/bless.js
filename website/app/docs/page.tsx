import { useState } from "react"
import { Link } from "blessjs"
import { Icon, Star } from "../icons"
import { Code } from "../code"

const starter = "create-bless-0.1.0-alpha.1.tgz"
const sample = `import { useState } from "react"
import type { PageProps } from "blessjs"

export function load() {
  return { greeting: "Hello from Bless" }
}

export default function Page({ data }: PageProps<typeof load>) {
  const [stars, set] = useState(0)
  return (
    <main>
      <h1>{data.greeting}</h1>
      <button onClick={() => set(stars + 1)}>
        Add a star · {stars}
      </button>
    </main>
  )
}`
const api = `export function GET() {
  return Response.json({ message: "Hello from Bless" })
}`
const sections = [
  ["start", "Quick start"], ["routes", "File-based routing"], ["loaders", "Server loaders"],
  ["runtime", "The Blood runtime"], ["debugging", "Inspect a page"], ["production", "Production build"],
  ["standalone", "Standalone builds"]
]

export default function Guide() {
  const [node, setNode] = useState(false)
  const flag = node ? " -- --engine node" : ""
  const command = `npx --yes ./${starter} my-app
cd my-app
npm run dev${flag}`

  return <div className="container guide-layout">
    <title>Documentation — Bless</title>
    <meta name="description" content="Create a Bless app, build your first route, load data on the server and inspect what reached the browser."/>
    <aside>
      <div className="section-name"><Star size={15}/>Documentation</div>
      <nav aria-label="On this page">
        {sections.map(([id,title]) => <a href={"#" + id} key={id}>{title}</a>)}
      </nav>
      <Link href="/" className="small-link"><Icon name="back" size={15}/> Back home</Link>
    </aside>
    <article className="docs">
      <section id="start">
        <h1>Get <em>started.</em></h1>
        <p className="lead">Build your first Bless page with React and TypeScript. You’ll need Node.js 22.18 or later and npm 10.</p>
        <p>Download the alpha starter into an empty folder outside any npm project. It includes the framework and prebuilt Blood binaries. There’s no global install.</p>
        <a href={"/" + starter} className="button primary" download><Icon name="download" size={18}/>Download starter</a>
        <small>{starter} · 582 KiB</small>
        <h2 className="choose-server">Choose a local server</h2>
        <div className="server-options" role="group" aria-label="Server adapter">
          <button aria-pressed={!node} onClick={()=>setNode(false)}>Blood</button>
          <button aria-pressed={node} onClick={()=>setNode(true)}>Node.js</button>
        </div>
        <p aria-live="polite">{node ? "The Node adapter handles both HTTP and React rendering. Choose this if your machine can’t run the native listener." : "The experimental Blood listener runs on Apple silicon Macs and Linux arm64 with glibc. On other machines, choose Node.js."}</p>
        <p>Open a terminal in the download folder and run these commands. The first install fetches the app’s dependencies from npm.</p>
        <Code value={command} file="Terminal" terminal/>
        <p>Open <code>http://127.0.0.1:3000</code> and click <strong>Add a star</strong>. Change the greeting in <code>app/page.tsx</code> and save. The greeting should update while your star count stays put.</p>
      </section>
      <section id="routes">
        <h2>File-based routing</h2>
        <p>A page is a React component exported as the default from a file named <code>page.tsx</code>. Add a folder for each URL segment. A layout wraps the pages beneath it and stays mounted as you navigate with <code>Link</code>.</p>
        <dl>
          <div><dt>app/page.tsx</dt><dd>/</dd></div>
          <div><dt>app/about/page.tsx</dt><dd>/about</dd></div>
          <div><dt>app/records/[slug]/page.tsx</dt><dd>/records/blue-hour</dd></div>
        </dl>
        <p>For an API, export an HTTP method from a <code>route.ts</code> file. Save this example and visit <code>/api/hello</code> to see the JSON response.</p>
        <Code value={api} file="app/api/hello/route.ts"/>
      </section>
      <section id="loaders">
        <h2>Server loaders</h2>
        <p>Export <code>load()</code> beside your component to read data on the server. The component receives the result as <code>data</code>. TypeScript follows changes to the result through <code>PageProps</code>.</p>
        <p>You can import a database client just for <code>load()</code>. Bless removes the loader and its private imports when it builds the browser code. Your component can filter the returned rows with <code>useState</code> in that same file.</p>
        <Code value={sample} file="app/page.tsx"/>
        <p><strong>Everything you return is public.</strong> Keep credentials and database connections inside the loader. Only return JSON the visitor should see. Data is fresh on each request by default.</p>
        <Link className="small-link" href="/#example">See the working example <Icon name="arrow" size={16}/></Link>
      </section>
      <section id="runtime">
        <h2>The Blood runtime</h2>
        <p>Consider a record shop. When a browser requests an album cover, Blood serves the file directly in native code. When it requests <code>/records/blue-hour</code>, Blood matches the URL to <code>app/records/[slug]/page.tsx</code> and passes the page to the JavaScript engine.</p>
        <p>In a <a className="inline" href="#standalone">standalone build</a>, Bless embeds QuickJS-NG in the server process. The engine stays warm between requests, runs the loader, and renders the page with React. The downloadable alpha starter runs that work in a separate Node.js process.</p>
      </section>
      <section id="debugging">
        <h2>Inspect a page</h2>
        <p>Visit the page first. From a second terminal in <code>my-app</code>, run the command below. Bless shows the matching route, client bundle, cache decision and timing from the last local request.</p>
        <Code value="npm run explain -- /" file="Terminal" terminal/>
      </section>
      <section id="production">
        <h2>Production build</h2>
        <p>Stop the development server, then check types, build the app and start the production server with the adapter you selected above.</p>
        <Code value={`npm run check
npm run build
npm start${flag}`} file="Terminal" terminal/>
        <p>This alpha is for local evaluation. Keep it on loopback. Read the <a className="inline" href="https://github.com/handotdev/bless.js" target="_blank" rel="noreferrer">project documentation</a> for operating limits and platform support.</p>
      </section>
      <section id="standalone">
        <h2>Standalone builds</h2>
        <p><strong>Experimental.</strong> The downloadable alpha starter supports the <a className="inline" href="#production">production build</a> above. Standalone builds are in development.</p>
        <p>Node.js and npm build the app on your development machine. Bless packages the server, JavaScript engine, routes, browser code, and public assets into one executable for your target platform.</p>
        <p>For a record shop, you can copy that file to a compatible server and run <code>./record-shop</code> without installing Node.js. Keep secrets and writable data, such as the shop’s SQLite database, outside the executable.</p>
        <p>If your app depends on native Node.js addons or unsupported Node.js APIs, use the Node.js renderer.</p>
      </section>
    </article>
  </div>
}
