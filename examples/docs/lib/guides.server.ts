import samples from "./snippets.json"
import benchmarks from "../public/benchmarks.json"
import { chapters, quickStart } from "./contents"

type Example = { file:string, source:string, terminal?:boolean }
type Section = { id?:string, title:string, text:string[], examples?:Example[], after?:string, table?:string, explorer?:boolean, download?:boolean }
const shell = (source:string, file="Terminal"):Example => ({file,source,terminal:true})
const code = (source:string, file:string):Example => ({file,source})
const startService = shell('npm start -- --engine node --host 0.0.0.0 --port "$PORT"', "Start command")
const pages: Record<string,Section[]> = {
  "/start": [
    { title:"Make a local app", text:[
      "Use Node.js 22.18+ and npm 10+. Run these commands in the folder where you keep your projects. The installer creates `my-app` and installs `vessel-react`, React and TypeScript."
    ], examples:[shell(quickStart)] },
    { title:"Make the first change", text:[
      "Open the URL in your terminal. Click Add a star twice. In `app/page.tsx`, change `greeting` from “Hello” to “Welcome” and save. The heading and tab title update together, and both stars stay.",
      "If port 3000 is busy, run `npm run dev -- --port 3001`. On a machine without a compatible Blood listener, use `npm run dev -- --engine node`."
    ] },
    { title:"Add your first route", text:[
      "Keep the server running. Add the file below and visit `/weather/Oslo?units=F`. You should see Oslo (F). Save the city, then follow Home. This example reads your URL and makes no external weather request."
    ], examples:[code(samples.weather,"app/weather/[city]/page.tsx")] },
    { title:"Inspect the result", text:[
      "Open another terminal in `my-app`. Quote the query string so Vessel can find the same request. The first command reads the last local trace. The second checks the inferred types."
    ], examples:[shell('npm run explain -- "/weather/Oslo?units=F"\nnpm run check')] },
    { title:"Run a production build", text:[
      "Stop the development server with Ctrl-C. In `my-app`, build the app and serve it locally. If you used the Node.js adapter, replace the last command with `npm start -- --engine node`."
    ], examples:[shell("npm run build\nnpm start")] },
    { title:"More ways to install", text:[
      "Use `npx create-vessel-app@latest .` inside an empty folder to install there. Omit the directory to enter a name at the prompt, or use `--yes` to accept `my-vessel-app`.",
      "Add `--no-install` to write the project without installing dependencies. Use `--offline` for a populated npm cache. If a download fails, run `npm ci` inside the new project when you reconnect."
    ] }
  ],
  "/routing":[
    { title:"Match the file", text:[
      "`app/page.tsx` owns the root. A folder contributes a path segment. `app/records/[slug]/page.tsx` matches one value. Annotate the loader with `LoadContext<\"slug\">`. A union such as `\"artist\" | \"slug\"` describes two parameters. You supply those names. An annotation that repeats a folder typo can still type-check.",
      "Literal segments win before parameters. Two patterns that differ only by the parameter name conflict. Move one under another literal path. A public file wins over a dynamic route."
    ] },
    { title:"Read the URL once", text:[
      "One trailing slash is optional. Repeated slashes, dot segments, invalid escapes, backslashes and encoded slashes are refused. The matcher decodes each segment once. Browsers may normalize a URL before sending it.",
      "Query strings do not choose a file. Read them through `new URL(request.url).searchParams`. Use `history.replaceState(history.state, \"\", url)` to keep a local filter shareable without dropping the current history identifier."
    ] },
    { title:"Keep a layout", text:[
      "Export a default component accepting `children` in `app/layout.tsx`. A nested `layout.tsx` wraps only its subtree. Shared layouts remain mounted on client navigation. Vessel supplies the HTML document. Put a `title` element in the page.",
      "Use `Link` from `vessel-react` for pages. It renders an ordinary anchor. Modified clicks open normally. After matching, the browser can fetch route code and data together. On a large site, focus or hover may first fetch a small route map. It does not run a loader. Browser history restores scroll. Keep important page state in the URL."
    ] },
    { title:"Handle a request", text:[
      "Save the file below. Open `/api/records?q=Blue`. A handler takes a Web Request plus a second argument with `params`. It returns a Web Response. Export GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS. GET also supplies HEAD unless overridden. Other methods get 405 with Allow."
    ], examples:[code(samples.api,"app/api/records/route.ts")] },
    { title:"Style the page", text:[
      "Import plain CSS in a layout, or import a `*.module.css` file and use its class names on the component. Link a file in `public/` from the root. The URL of `public/mark.svg` is `/mark.svg`. Only put files there that everyone may read."
    ] }
  ],
  "/data":[
    { title:"Start with a small catalog", text:[
      "Make the following two files in a generated app. The catalog stands in for a database. Keep database drivers and file access in a module named `*.server.ts`.",
      "The compiler removes the named loader and its exclusive dependencies before resolving browser imports. A shared helper or a top-level side effect can also run in the browser. Move private initialization behind the loader boundary."
    ], examples:[code(samples.catalog,"lib/catalog.server.ts"),code(samples.page,"app/page.tsx")] },
    { title:"Follow the data", text:[
      "Open the page source. The records are already in the HTML. Hydration reads the same snapshot, so the initial loader runs once. Type Blue and React filters the list in memory. Add the detail page in Caching to open a record.",
      "Change `title` to `name` in the query result, then run `npm run check`. TypeScript points to each use of `title` because the component infers its props from `PageProps<typeof load>`. Restore `title` before continuing."
    ] },
    { title:"Try a real query", text:[
      "In an unmodified starter, save this one file as `app/crate/page.tsx`. It reuses the starter stylesheet. Node’s built-in SQLite creates three records in memory for each request. The driver and SQL stay in the loader. Node 22 prints an experimental warning.",
      "Open `/crate`, type `i` and leave it there. Change `DESC` to `ASC` in the SQL. After Rain should jump ahead of Melt Index while the search stays put. Follow Back to the starter, then go Back in the browser. The filter returns from the URL.",
      "View source on `/crate?q=i`. The two matches appear in the HTML. The public JSON also contains Blue Hour. Inspect the JS responses for `node:sqlite` and `SELECT title`. Neither belongs there. Run `npm run explain -- '/crate?q=i'` from the app to see which chunks loaded.",
      "Rename `year: Number(r.year)` to `released: Number(r.year)` and run `npm run check`. The old `r.year` in JSX now fails. Change it to `r.released` and check again."
    ], examples:[code(samples.crate,"app/crate/page.tsx")] },
    { title:"Treat the result as public", text:[
      "Return only the fields the current visitor may see. Anyone receiving a response can read the entire snapshot, including properties the component never displays. Never return credentials, database handles or private notes.",
      "Use strings, finite JSON numbers, booleans, null, arrays and plain objects. Convert dates to strings and large integers to decimal text. Vessel rejects cycles, undefined, non-finite numbers, negative zero, sparse arrays, getters and class instances."
    ] },
    { title:"Choose a status and headers", text:[
      "Throw `new Response(null, { status: 404 })` for an absent record. For a redirect, throw a Response with status 303 and a Location header. Set headers on the loader context. Append each Set-Cookie separately. Page responses use private, no-store. API handlers can set their own policy.",
      "Read cookies and authorization from the Request only on private loaders. Use `request.signal` to cancel ongoing work after a client disconnect or deadline."
    ] }
  ],
  "/cache":[
    { title:"Start fresh", text:[
      "By default each page request runs its loader. A route with no loader needs only a default component. Fingerprinted browser assets are immutable for a year in production. Ordinary public files require revalidation.",
      "After creating the catalog in Data & privacy, add this detail page. Visit `/records/blue-hour` twice from a new session. A missing slug returns a real 404."
    ], examples:[code(samples.record,"app/records/[slug]/page.tsx")] },
    { title:"Opt into public data", text:[
      "Declare a literal `cache` object directly beside `load` with an integer duration from 1 to 86,400 seconds. A single renderer shares the validated result by route and complete request URL, including origin and query order. It still renders HTML for each visit.",
      "A shared loader gets a headerless Request. Cookie, Authorization, Range and any header outside a small set of ordinary browser headers bypass reuse. Explicit no-cache, no-store or max-age=0 also bypass reuse. Setting response headers prevents storage. Never opt in when data depends on identity, language, location or mutable globals. TypeScript cannot infer that contract."
    ] },
    { title:"Refresh the catalog", text:[
      "Import `invalidate` from `vessel-react/server` and call `invalidate()` in the API handler after a successful write. This clears all public entries in that renderer. An older in-flight result cannot repopulate a cleared entry. Callers waiting on the same eligible miss share one load.",
      "The store holds up to 512 entries and 16 MiB of serialized results. Expiry, eviction, a rebuild in development or a process restart also end reuse. Multiple replicas need their own coordination. Browser history and saved picks have separate lifetimes."
    ] }
  ],
  "/debugging":[
    { title:"Ask what happened", text:[
      "Start your app with `npm run dev` and open its home page. Run these commands in a second terminal inside the app. The first prints a report. The second returns the same information as JSON.",
      "For another page, replace `/` with the exact path you visited. Quote the path if it includes a query, as in `npm run explain -- \"/weather/Oslo?units=F\"`."
    ], examples:[shell("npm run explain -- /\nnpm run --silent explain -- / --json")] },
    { title:"Read build facts first", text:[
      "The winning file and layouts explain routing. The server list shows loader-only app dependencies. Chunk sizes are gzip estimates. Page-only counts initial JavaScript used by just that route. The largest app input is measured before compression. Large route maps can have deferred sections. A static path shows file facts.",
      "After a change, compare the total gzip difference with the largest growing input. The import chain shows how it reached this page. Input sizes are measured before compression and can overlap across pages. Move work into `load` when the component needs only its result."
    ] },
    { title:"Then read the observation", text:[
      "An observation describes a handler for the exact request target and build. Empty means there was no matching local trace. Reply counts the body prepared for delivery, the decoded representation and the public JSON before HTML escaping. Never add these overlapping sizes. Vessel stores no raw query, body or cookie. Inspecting a trace never sends a request.",
      "Routing is the adapter’s selection time. Blood ingress includes scheduling and transfer until Node receives the request. Return transfer is unmeasured. Handler includes setup, the loader or cache wait and render. Those rows overlap. A dash marks unavailable data.",
      "A Cookie bypass on the shop is expected after saving a pick. Try a fresh window and revisit twice to see how an anonymous request differs. A 504 names the phase stopped by the deadline. If an API producer failed after writing headers, the original status remains visible alongside an interrupted stream notice."
    ] },
    { title:"Fix a broken edit", text:[
      "Read the terminal for file and line. A server-only import error includes the chain. Move access into `load` and pass public data to the component. For a route conflict, change a literal segment. For an unexpected loader failure, verify the data source and JSON shape.",
      "Save again to retry. A failed production build keeps the previous release. Unexpected production errors omit source locations, exception text and stack traces.",
      "Above 32 routes, dev compiles pages and handlers on first use. Their first visit can take longer and discover an import error. Explain marks unvisited routes as uncompiled. A production build always checks the whole app."
    ] }
  ],
  "/deployment":[
    { title:"Choose a host", text:[
      "For the single-page starter, [export the homepage](#export) and upload it to [Vercel](#vercel), [Netlify](#netlify) or [Cloudflare Pages](#cloudflare-pages). The animation, theme switch and star counter run in the browser.",
      "For dynamic routes like `/weather/[city]`, per-request loaders or API handlers, run a Node.js service on [Render](#render) or [Railway](#railway). Push your app and `package-lock.json` to GitHub. Set the service root to the folder containing `package.json`.",
      "Vessel is in alpha. Use test data and keep the server behind the host’s HTTPS proxy. Review the [server settings](#part-3) before taking traffic."
    ] },
    { id:"export", title:"Export the starter", text:[
      "This example captures only the public `/` page of the Vessel 0.2.0 alpha starter. Any loader data in that page becomes public and stays fixed until you export again. Never upload the whole `.vessel` directory. It contains server code and request traces.",
      "Open two terminals in `my-app` on macOS or Linux. In the first, build the app and wait for the production server to print its URL. In the second, save the HTML and browser assets to a fresh `site` folder. Move any previous `site` folder aside first."
    ], examples:[
      shell("npm run build && npm start -- --engine node --port 4173", "Terminal 1"),
      shell(`mkdir site &&
  cp -R public/. site/ &&
  mkdir site/_bless &&
  cp .vessel/build/client/*.{js,css,json} site/_bless/ &&
  curl -fsS http://127.0.0.1:4173/ -o site/index.html`, "Terminal 2 · Bash or Zsh")
    ], after:"Check that `site/index.html` and `site/_bless/` exist. Stop the server with Ctrl-C, then upload just `site` using one of the examples below." },
    { id:"vercel", title:"Vercel", text:[
      "Drag the [exported folder](#export) onto [Vercel Drop](https://vercel.com/drop) or run the command below from `my-app`. Sign in and create a project for `site`. Choose Other if prompted for a framework.",
      "The [Vercel CLI](https://vercel.com/docs/cli/deploying-from-cli) publishes the first deployment to production. Later deployments are previews by default. To publish an update, add `--prod` and link the new export to the existing project when prompted."
    ], examples:[shell("npx vercel@latest deploy ./site")],
      after:"Open the returned URL, click Add a star and refresh. If styles are missing or the button does nothing, check that the upload included `_bless` alongside `index.html`." },
    { id:"netlify", title:"Netlify", text:[
      "Open [Netlify Drop](https://app.netlify.com/drop) and drag in the [exported folder](#export). Open the assigned `.netlify.app` URL and try the theme switch.",
      "To update the same site, rebuild and export again. Open the project’s Deploys page and drop the new `site` folder into the [manual deploy area](https://docs.netlify.com/deploy/create-deploys/#drag-and-drop)."
    ] },
    { id:"cloudflare-pages", title:"Cloudflare Pages", text:[
      "Run these commands from `my-app` after [exporting the starter](#export). Choose a project name and production branch when Wrangler prompts you. Run the deploy command from that branch."
    ], examples:[shell("npx wrangler login\nnpx wrangler pages project create\nnpx wrangler pages deploy ./site")],
      after:"Visit the `.pages.dev` URL. Repeat the last command after each export. If you later want Git integration, create a new Pages project. [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) projects can’t switch to Git." },
    { id:"render", title:"Render", text:[
      "Create a [Web Service](https://render.com/docs/web-services) and connect your GitHub repository. Select Node and use Node.js 22.18 or later. Enter the commands below in the build and start fields. The build includes TypeScript from the starter’s development dependencies."
    ], examples:[shell("npm ci --include=dev && npm run build", "Build command"), startService],
      after:"Select Deploy Web Service. Set `VESSEL_ORIGIN` to the assigned HTTPS origin, such as `https://my-app.onrender.com`, and redeploy. Open a dynamic route in a new tab and refresh it." },
    { id:"railway", title:"Railway", text:[
      "In a new Railway project, choose Deploy from GitHub repo and select your app. Railpack installs the dependencies. Use Node.js 22.18 or later and set the [build and start commands](https://docs.railway.com/builds/build-and-start-commands) in the service settings."
    ], examples:[shell("npm run build", "Build command"), startService],
      after:"After deployment, open [Public Networking](https://docs.railway.com/networking/public-networking) and select Generate Domain. Set `VESSEL_ORIGIN` to the resulting HTTPS origin and deploy the changes. If the domain returns a 502, check that the server listens on `0.0.0.0` and the port Railway supplies." },
    { id:"part-2", title:"Choose an engine", text:[
      "Vessel bundles the Blood listener for Apple silicon Macs and Linux arm64 and x64 with glibc. A supervisor maintains a warm Node renderer over a private Unix socket. Blood is experimental. Keep it on a trusted network behind a mature proxy.",
      "For the direct Node adapter, use `npm start -- --engine node`. Both listeners use the same build. There is no automatic switch. A running process keeps its own release when a new build succeeds. Start a new process to serve the update."
    ], examples:[shell("npm run build\nnpm start", "Local production server")] },
    { id:"part-3", title:"Server settings", text:[
      "Ship `.vessel/build`, the project manifest, production dependencies and any files your loader reads itself. Make `.vessel` writable for local process state. Keep the shop’s `.data` directory on persistent storage. A disposable container loses its picks when removed.",
      "At an HTTPS proxy, set `VESSEL_ORIGIN` to the exact external origin, for example `https://records.example`. Terminate TLS at the proxy. Forward the correct Host and strip untrusted forwarding headers. Keep request bodies under 1 MiB and application work under nine seconds."
    ] },
    { id:"part-4", title:"Build one executable", text:[
      "The experimental standalone build embeds Blood and V8. Use Node.js and npm to build the app. The target machine needs compatible system libraries and no Node installation. Use the ordinary build for native Node addons or unsupported Node APIs.",
      "Stop the server with Ctrl-C, then run these commands in `my-app`. For a different project name, use the path printed by the build. Keep secrets and writable data outside the executable.",
      "Add `--target linux-arm64` or `--target linux-x64` to the build command to target a glibc Linux host. The Apple silicon build needs macOS and `codesign`."
    ], examples:[shell("npm run build -- --standalone\n./dist/my-app --host 127.0.0.1 --port 3000")] }
  ],
  "/benchmarks":[
    { title:"Fresh React HTML on Linux", table:"linux", text:[
      "With 32 concurrent clients, standalone Vessel had 95.5% lower median response time (p50) than Next.js App Router. The median time to receive the full response was 0.69 ms for Vessel and 15.27 ms for Next.js. Vessel had a lower p50 in all 12 rounds.",
      "Vessel also used 94.6% less CPU time per request and 88.6% less resident memory across the server processes. At p95, response times were 1.19 ms for Vessel and 24.21 ms for Next.js.",
      "On December 24, 2026, we tested a 100-page React catalog in a Linux ARM64 virtual machine on an Apple M4 Pro. Each request rendered fresh HTML with a unique ID. Each client checked the response before sending another request."
    ] },
    { title:"Explore the trials", explorer:true, text:[
      "Pick a workload, a measurement and a comparison server. Select a round to see the individual results. The bars default to each server’s median. The paired change compares the two servers within each round before taking the median.",
      "The lead changes with the workload. On macOS at 32 clients, TanStack Start handled more JSON requests per second, and React Router’s Node adapter served more large SVGs. The separate Next.js Pages Router run used the same standalone executable."
    ] },
    { title:"Fresh React HTML on macOS", table:"ssr", text:[
      "On macOS, median response time was 0.86 ms for Vessel and 14.21 ms for Next.js App Router. Vessel served 33,388 requests per second and Next.js served 2,214. Each row summarizes the same 12 rounds on macOS."
    ] },
    { title:"Signed-in record shop", table:"shop", text:[
      "Each shopper searched the catalog, opened record pages, saved a record and removed it. Every ten requests included six fresh pages, two JSON reads and two SQLite writes. Each client had its own session. The test checked its final saved list against the database.",
      "Both Next.js routers ran in this study. The Pages Router used `getServerSideProps` for HTML. Both used an App Router handler for JSON."
    ] },
    { title:"Preview on a shared Mac", table:"preview-overlap", text:[
      "We repeated the shop test with the 0.2.0-alpha.2 standalone preview. A separate Linux x64 test ran on the same Mac. Compare servers within this table. The different background load makes it unsuitable for measuring the change between releases."
    ] },
    { title:"How we measured", download:true, text:[
      "The main studies used a local Vessel 0.2.0-alpha.1 build, Next.js 16.5.3, TanStack Start 1.170.3 with Nitro and React Router 8.5.5. React Router Serve and the Node adapter used the same application build. Projects pinned React 19.3.1. Next.js App Router bundled its own React canary.",
      "Vessel ran Blood with one embedded V8 worker. Other production servers ran on Node.js 26.15.1. The Node.js 22.18.0 client ran on the same 14-core M4 Pro with macOS 26.6.2. Linux tests ran in an ARM64 virtual machine. The driver reused HTTP connections on loopback, without TLS or a CDN.",
      "Within each round, p50 and p95 measure how long it took 50% and 95% of requests to reach the last byte. The tables show the median of each measurement across rounds. We calculated the Linux reductions from the unrounded medians using Next.js App Router as the baseline.",
      "CPU time and resident memory (RSS) cover the server process tree. Summing RSS can count shared memory twice. The load generator shares the CPU with the servers and can limit throughput."
    ] },
    { title:"Browser and development", text:[
      "The homepage Browser charts use 12 fresh process launches per configuration. Chrome 159 opened the same record and clicked a counter. Navigation measures the next client-side page change. JavaScript sizes count external scripts compressed with gzip.",
      "Build times cover eight runs with dependencies installed. The Vessel production build emitted a standalone executable. Development used Blood with Node.js. For each framework we measured 12 dev launches and 120 edits. Each edit had to preserve the counter, the search and the current document through two animation frames."
    ] }
  ],
  "/from-next":[
    { title:"Keep the folder map", text:[
      "Begin with one read-only App Router page. Keep `app/page.tsx`, nested `layout.tsx` files, `[slug]` folders and named HTTP methods in `route.ts`. Remove html and body from your root layout. Vessel writes the document.",
      "Use `Link` from `vessel-react` for internal navigation. Use a regular anchor for external sites. CSS modules and public paths carry over. Replace framework image components with ordinary images and explicit dimensions."
    ] },
    { title:"Move one query", text:[
      "Move asynchronous reads from the component into a named `load` export. Type the context with `LoadContext<\"slug\">`. Read a query through the Request URL. The default component receives `PageProps<typeof load>` and can call hooks directly. No file directive is needed.",
      "Anything in the default component can ship to the browser. Isolate private modules with the `.server.ts` suffix. Return just the public fields your view needs."
    ] },
    { title:"Audit behavior before switching", text:[
      "Translate actions into authorized API handlers. Return Web Responses, validate request bodies and handle pending and failure states explicitly. Start with fresh data. Only opt into shared loader results after checking the privacy rules.",
      "There is no React Server Component protocol, server-action transport, automatic image pipeline, catch-all router or distributed cache in this alpha. Keep an existing Next.js app in place if it depends on those features. Compare one complete route before moving more."
    ] }
  ]
}

export function guide(path:string) {
  const index = chapters.findIndex(c=>c.path===path)
  if (index<0 || !pages[path]) throw new Response(null,{status:404})
  const sections = pages[path].map((s,i)=>({ ...s, id:s.id ?? "part-"+(i+1) }))
  return { ...chapters[index], index, sections,
    trials:path==="/benchmarks" ? {
      frameworks: benchmarks.frameworks,
      studies: benchmarks.studies
    } : null }
}
