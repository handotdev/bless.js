import { useEffect, useState } from "react"
import { Link } from "blessjs"
import { Listing } from "../ui"
import { Page, Search, github } from "../site"

const topics = [
  ["start", "Quick start"],
  ["routes", "File-based routing"],
  ["loaders", "Server loaders"],
  ["runtime", "The Blood runtime"],
  ["debugging", "Inspect a page"],
  ["production", "Production build"],
  ["standalone", "Standalone builds"],
]
const starter = "create-bless-0.1.0-alpha.1.tgz"
const demo = `import { useState } from "react"
import type { PageProps } from "blessjs"

export function load() {
  return { greeting: "Hello from Vessel" }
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
              Build your first Vessel page with React and TypeScript. You’ll need Node.js 22.18 or later and
              npm 10.
            </p>
            <p>
              Save the starter in an empty folder outside any npm project. It includes Vessel and the prebuilt
              Blood binaries.
            </p>
            <div className="download">
              <a download href={"/" + starter}>
                Download starter
              </a>
              <code>{starter} · 582 KiB</code>
            </div>
            <h3>Choose a local server</h3>
            <div className="engines" role="group" aria-label="Local server">
              {["Blood", "Node.js"].map((name, i) => (
                <button key={name} aria-pressed={node === Boolean(i)} onClick={() => useNode(Boolean(i))}>
                  {name}
                </button>
              ))}
            </div>
            <p aria-live="polite">
              {node
                ? "Choose Node.js on machines without a supported Blood binary. The same React pages and loaders work on either server."
                : "The experimental Blood listener runs on Apple silicon Macs and Linux arm64 with glibc. For other platforms, choose Node.js."}
            </p>
            <p>
              In the folder where you saved the starter, run these commands to create the app and install its
              dependencies.
            </p>
            <Listing
              file="Terminal"
              terminal
              source={`npx --yes ./${starter} my-app\ncd my-app\nnpm run dev${flags}`}
            />
            <p>
              Open <code>http://127.0.0.1:3000</code> and click <b>Add a star</b>. Edit the greeting in{" "}
              <code>app/page.tsx</code> and save. You should see the new greeting with your star count intact.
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
            <Listing file="app/page.tsx" source={demo} />
            <p>
              Vessel removes the loader and its private imports from the browser bundle. Everything you return
              is public. Keep credentials inside the loader and return only the data the visitor can see. By
              default, each request gets fresh data.
            </p>
            <a href="/#example">See the working example</a>
          </section>
          <section id="runtime">
            <h2>The Blood runtime</h2>
            <p>
              When a browser asks for an album cover, Blood serves the file directly. For{" "}
              <code>/records/blue-hour</code>, it matches the URL to <code>app/records/[slug]/page.tsx</code>{" "}
              and hands the page to the JavaScript engine.
            </p>
            <p>
              In the alpha starter, a separate Node.js process runs loaders and renders React. An experimental{" "}
              <a href="#standalone">standalone build</a> embeds QuickJS-NG in the server process and keeps it
              warm between requests.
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
              Keep this alpha on loopback for local evaluation. See the{" "}
              <a href={github}>project documentation</a> for platform support and operating limits.
            </p>
          </section>
          <section id="standalone">
            <h2>Standalone builds</h2>
            <p>
              <b>Experimental.</b> The downloadable starter supports the{" "}
              <a href="#production">production build</a> above. Standalone builds are still in development.
            </p>
            <p>
              Node.js and npm build the app on your machine. Vessel packages the server, JavaScript engine,
              routes, browser code and public assets into one executable for the target platform.
            </p>
            <p>
              For a record shop, you could copy that file to a compatible server and run{" "}
              <code>./record-shop</code> without installing Node.js. Keep secrets and writable files like the
              shop’s SQLite database outside the executable.
            </p>
            <p>Use the Node.js renderer if your app depends on native addons or unsupported Node.js APIs.</p>
            <Link href="/start">Explore the repository guides</Link>
          </section>
        </article>
      </main>
    </Page>
  )
}
