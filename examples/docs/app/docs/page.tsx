import { useEffect, useState } from "react"
import { Link } from "blessjs"
import { Listing } from "../ui"
import { Page, Search } from "../site"
import { quickStart } from "../../lib/contents"

const topics = [
  ["start", "Quick start"],
  ["installation", "Installation options"],
  ["routes", "File-based routing"],
  ["loaders", "Server loaders"],
  ["runtime", "The Blood runtime"],
  ["debugging", "Inspect a page"],
  ["production", "Production build"],
  ["standalone", "Standalone builds"],
]
const demo = `import { useState } from "react"
import type { LoadContext, PageProps } from "vessel-react"

export function load({ params }: LoadContext<"name">) {
  return { greeting: "Hello, " + params.name }
}

export default function Page({ data }: PageProps<typeof load>) {
  const [stars, setStars] = useState(0)

  return (
    <main>
      <h1>{data.greeting}</h1>
      <button onClick={() => setStars(stars + 1)}>
        Add a star · {stars}
      </button>
    </main>
  )
}`

function Contents() {
  const [active, select] = useState("start")
  const [open, expand] = useState(false)
  useEffect(() => {
    const parts = topics.map(([id]) => document.getElementById(id)!)
    function update() {
      const atEnd = innerHeight + scrollY >= document.documentElement.scrollHeight - 4
      const current = parts.filter((el) => el.getBoundingClientRect().top <= 100).pop()
      select(atEnd ? "standalone" : current?.id || "start")
    }
    update()
    window.addEventListener("scroll", update, { passive: true })
    return () => window.removeEventListener("scroll", update)
  }, [])
  return (
    <aside>
      <div className="contents">
        <button
          className="tocButton"
          aria-controls="docs-index"
          aria-expanded={open}
          onClick={() => expand(!open)}
        >
          Documentation <span aria-hidden="true">{open ? "−" : "+"}</span>
        </button>
        <strong>Documentation</strong>
        <nav id="docs-index" aria-label="On this page" className={open ? "expanded" : ""}>
          {topics.map(([id, label]) => (
            <a
              href={"#" + id}
              key={id}
              onClick={() => expand(false)}
              aria-current={active === id ? "location" : undefined}
            >
              {label}
            </a>
          ))}
          <Link href="/deployment">Deployment</Link>
          <Link href="/">Back home</Link>
        </nav>
        <Search />
      </div>
    </aside>
  )
}

export default function Docs() {
  const [node, useNode] = useState(false)
  const flags = node ? " -- --engine node" : ""
  return (
    <Page>
      <main className="documentation">
        <title>Documentation — Vessel</title>
        <meta
          name="description"
          content="Create a React app with Vessel, add routes and server loaders, and run it with Blood or Node.js."
        />
        <Contents />
        <article>
          <section id="start">
            <h1>Get started.</h1>
            <p className="lead">
              Create a React and TypeScript app with Node.js 22.18+ and npm 10+.
            </p>
            <Listing file="Terminal" terminal source={quickStart + flags} />
            <p>
              <a href="https://www.npmjs.com/package/create-vessel-app">create-vessel-app</a> creates{" "}
              <code>my-app</code> and installs React, TypeScript and{" "}
              <a href="https://www.npmjs.com/package/vessel-react">vessel-react</a>. Blood comes bundled.
            </p>
            <h3>Make your first edit</h3>
            <p>
              Open the URL in your terminal and click <b>Add a star</b> twice. In <code>app/page.tsx</code>,
              change <code>"Hello"</code> to <code>"Welcome"</code> and save. The heading changes and both
              stars stay.
            </p>
            <Link href="/start">Build your first dynamic route →</Link>
          </section>
          <section id="installation">
            <h2>Installation options</h2>
            <p>
              Omit <code>my-app</code> to enter a name at the prompt. To use the current folder, run{" "}
              <code>npx create-vessel-app@latest .</code> in an empty directory and skip <code>cd my-app</code>.
            </p>
            <dl className="installFlags">
              <div><dt>--yes</dt><dd>Use my-vessel-app if you omit the name.</dd></div>
              <div><dt>--no-install</dt><dd>Write the files, then install later with npm ci.</dd></div>
              <div><dt>--offline</dt><dd>Install dependencies from a populated npm cache.</dd></div>
            </dl>
            <p>
              If installation stops after creating the files, open the app directory and run <code>npm ci</code>,
              then <code>npm run dev</code>. If port 3000 is busy, use <code>npm run dev -- --port 3001</code>.
            </p>
            <h3>Local server</h3>
            <div className="engines" role="group" aria-label="Local server">
              {["Blood", "Node.js"].map((name, i) => (
                <button key={name} aria-pressed={node === Boolean(i)} onClick={() => useNode(Boolean(i))}>
                  {name}
                </button>
              ))}
            </div>
            <p aria-live="polite">
              {node
                ? "Use Node.js directly on machines without a compatible Blood binary. The same pages and loaders work with either server."
                : "Blood handles HTTP by default on Apple silicon Macs and on Linux ARM64 or x64 with glibc. On other platforms, choose Node.js."}
            </p>
            <Listing file="Terminal" terminal source={`npm run dev${flags}`} />
            <p>
              Import components and types from <code>vessel-react</code>. Use{" "}
              <code>vessel-react/server</code> for server utilities such as <code>invalidate</code>.
            </p>
          </section>
          <section id="routes">
            <h2>File-based routing</h2>
            <p>
              Each folder under <code>app</code> adds a URL segment. Export a React component as the default
              from <code>page.tsx</code>. A shared <code>layout.tsx</code> stays mounted when you navigate
              between its pages with <code>Link</code>.
            </p>
            <dl>
              {[
                ["app/page.tsx", "/"],
                ["app/about/page.tsx", "/about"],
                ["app/records/[slug]/page.tsx", "/records/blue-hour"],
              ].map(([file, url]) => (
                <div key={file}>
                  <dt>{file}</dt>
                  <dd>{url}</dd>
                </div>
              ))}
            </dl>
            <p>
              To add an API, export an HTTP method from <code>route.ts</code>. Visit <code>/api/hello</code>{" "}
              to see this response.
            </p>
            <Listing
              file="app/api/hello/route.ts"
              source={'export function GET() {\n  return Response.json({ message: "Hello from Vessel" })\n}'}
            />
            <Link href="/routing">Routing guide</Link>
          </section>
          <section id="loaders">
            <h2>Server loaders</h2>
            <p>
              Export <code>load()</code> alongside your component. Vessel runs the loader on the server and
              passes its result to the page as <code>data</code>. TypeScript infers the props from the return
              value.
            </p>
            <p>
              Create the file below and visit <code>/hello/Emi</code>. The server reads the name from the URL.
              Clicking the button updates local React state.
            </p>
            <Listing file="app/hello/[name]/page.tsx" source={demo} />
            <p>
              Vessel removes the loader and its private imports from the browser bundle. Everything you return
              is public. Keep credentials inside the loader and return only the data the visitor can see. By
              default, each request gets fresh data.
            </p>
            <p>
              Try the <Link href="/example">record picker</Link>. To run it locally, extract{" "}
              <a href="/record-picker.zip" download>the example</a> into <code>my-app</code> and visit{" "}
              <code>/example</code>.
            </p>
          </section>
          <section id="runtime">
            <h2>The Blood runtime</h2>
            <p>
              When a browser asks for an album cover, Blood serves the file directly. For{" "}
              <code>/records/blue-hour</code>, it matches the URL to <code>app/records/[slug]/page.tsx</code>{" "}
              and hands the page to the JavaScript engine.
            </p>
            <p>
              By default, a separate Node.js process runs loaders and renders React. The experimental{" "}
              <a href="#standalone">standalone build</a> embeds V8 in the Blood server process.
            </p>
          </section>
          <section id="debugging">
            <h2>Inspect a page</h2>
            <p>
              Visit your home page, then open a second terminal in <code>my-app</code>. This command shows the
              route, browser bundle, cache decision and timing for the last local request.
            </p>
            <Listing file="Terminal" terminal source="npm run explain -- /" />
            <Link href="/debugging">Debugging guide</Link>
          </section>
          <section id="production">
            <h2>Production build</h2>
            <p>
              Stop the development server. Check your types, build the app and start it with the server you
              selected above.
            </p>
            <Listing file="Terminal" terminal source={`npm run check\nnpm run build\nnpm start${flags}`} />
            <p>
              Publish the starter on Vercel, Netlify or Cloudflare Pages. For dynamic routes and API
              handlers, run the Node.js server on Render or Railway.
            </p>
            <Link href="/deployment">Choose a host and deploy →</Link>
          </section>
          <section id="standalone">
            <h2>Standalone builds</h2>
            <p>
              <b>Experimental.</b> Node.js and npm build your app. Vessel packages Blood, V8, routes, browser
              code and public assets into one executable. Stop the server, then run these commands in <code>my-app</code>.
            </p>
            <Listing file="Terminal" terminal source={"npm run build -- --standalone\n./dist/my-app"} />
            <p>
              The executable runs on a compatible machine without Node.js. Keep secrets and writable files
              like SQLite databases outside the executable.
            </p>
            <p>Use the Node.js renderer if your app depends on native addons or unsupported Node.js APIs.</p>
            <Link href="/deployment">Deployment guide</Link>
          </section>
        </article>
      </main>
    </Page>
  )
}
