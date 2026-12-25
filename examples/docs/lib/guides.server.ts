import samples from "./snippets.json"
import { release } from "./delivery.server"
import { releases } from "./releases.server"
import benchmarks from "../public/benchmarks.json"
import { chapters, quickStart } from "./contents"
import { migrationSections, type Topic } from "./migration"

type Example = { file:string, source:string, terminal?:boolean, engine?:boolean }
type ComparisonRow = [string, string, string, string]
type Section = {
  id?:string, anchor?:string, showEngineHint?:boolean, paths?:[string,string][],
  title:string, text:string[], examples?:Example[], after?:string,
  prompt?:string, topics?:Topic[],
  comparison?:{ headings:ComparisonRow, rows:ComparisonRow[] },
  table?:string, explorer?:boolean, download?:boolean, study?:"scripts" | "timing" | "package"
}
const shell = (source:string, file="Terminal"):Example => ({file,source,terminal:true})
const code = (source:string, file:string):Example => ({file,source})
const startService = shell("npm start -- --engine node --host 0.0.0.0", "Start command")
const latest = releases[0].version
const pages: Record<string,Section[]> = {
  "/start": [
    { title:"Make a local app", showEngineHint:true, text:[
      "Use a patched Node.js release (22.24.0 or newer) and npm 10+. Run [create-vessel-app](https://www.npmjs.com/package/create-vessel-app) to create `my-app` with React, TypeScript and [vessel-react](https://www.npmjs.com/package/vessel-react)."
    ], examples:[{...shell(quickStart), engine:true}],
      after:"[Quick start for coding agents](/start.md) · [Migrate an existing app](/migration) · [Installation options](#installation)" },
    { title:"Make the first change", text:[
      "In a local terminal, `npm run dev` opens the app in your browser. If it doesn’t open, follow the printed URL. Use `npm run dev -- --no-open` to leave the browser closed.",
      "Click Add a star twice. In `app/page.tsx`, change `greeting` from “Hello” to “Welcome” and save. The heading and tab title update, and both stars stay.",
      "By default, `vessel dev` and `vessel start` try port 3000, then 3001, 3002 and so on until one is free. Both print the URL in your terminal.",
      "To choose a port, run `npm run dev -- --port 4000` or set the environment variable with `PORT=4000 npm run dev`. The `--port` flag (or `-p`) overrides `PORT`. If the requested port is busy, Vessel exits with an error. Use `--port 0` to let the operating system choose a free port."
    ] },
    { title:"Add your first route", text:[
      "Keep the server running. Create the file below and visit `/weather/Oslo?units=F`. You should see Oslo (F). Click Save city to toggle the button, then follow Home.",
      "The folder `[city]` supplies the city name. The server reads the units from the query string and returns both values to the React component. The button uses local state. This example makes no external weather request."
    ], examples:[code(samples.weather,"app/weather/[city]/page.tsx")] },
    { title:"Inspect the result", text:[
      "Open a second terminal in `my-app`. The first command shows the route, browser bundle, cache decision and timing for the weather request. Quote the query string to match the URL you visited. The second command checks the types."
    ], examples:[shell('npm run explain -- "/weather/Oslo?units=F"\nnpm run check')],
      after:"See [Debugging](/debugging) for help reading a trace or diagnosing a failed edit." },
    { title:"Run a production build", anchor:"production", text:[
      "Stop the dev server with Ctrl-C. Build the app and serve it locally using the server you selected above. Open the URL printed by `npm start`."
    ], examples:[{...shell("npm run build\nnpm start"), engine:true}],
      after:"The server build lives in `.vessel/build/`. For a static starter without the weather route, use `npm run export` to write `dist/`. See [Browser JavaScript](/rendering) to check what a visitor downloads, or [Deployment](/deployment) for hosting." },
    { title:"Installation options", anchor:"installation", text:[
      "Run `npx create-vessel-app@latest .` inside an empty directory to use it directly. Skip `cd my-app` in that case. Omit the directory to enter a name at the prompt, or run `npx create-vessel-app@latest --yes` to use `my-vessel-app`.",
      "Add `--no-install` to write the project files now and install later. Run `npm ci --ignore-scripts --include=dev --include=optional` inside the new project when you are ready. This also works if installation failed after the files were created.",
      "For a fully offline install, cache both the generator and the dependencies first. The first `--offline` below applies to npx. The second applies to the installer."
    ], examples:[shell("npx --offline create-vessel-app@latest my-app --offline")] },
    { id:"upgrade", title:"Upgrade an existing app", text:[
      `Review the [changelog](/changelog) and stop the dev server. Run these commands in the folder that contains your app’s \`package.json\`. After the install, \`npx vessel --version\` should print \`${latest}\`.`,
      "If you’re upgrading from alpha.12 or earlier, check [which pages load JavaScript](/rendering#inspect). Test interactive controls on a fresh visit as well as after following a link."
    ], examples:[shell(`npm install --save-exact vessel-react@${latest}\nnpx vessel --version\nnpm run check\nnpm run build\nnpm run explain -- /`)],
      after:"Commit `package.json` and `package-lock.json` together. Restart the server with the new build. For [standalone deployments](/deployment#part-4), rebuild the executable. If you build offline, prefetch the target runtime while you’re still connected." }
  ],
  "/migration":migrationSections(samples),
  "/routing":[
    { title:"Match the file", paths:[
      ["app/page.tsx","/"], ["app/about/page.tsx","/about"], ["app/records/[slug]/page.tsx","/records/blue-hour"], ["app/docs/[...slug]/page.tsx","/docs/guides/routing"]
    ], text:[
      "Export a React component as the default from `page.tsx`. Each folder under `app` adds a URL segment. `app/records/[slug]/page.tsx` matches one value. Annotate the loader with `LoadContext<\"slug\">`. A union such as `\"artist\" | \"slug\"` describes two parameters. You supply those names. An annotation that repeats a folder typo can still type-check.",
      "A [catch-all route](#catch-all) ends in `[...slug]` and matches one or more segments. For `/docs/guides/routing`, the loader receives `params.slug` as `[\"guides\", \"routing\"]`. Add `app/docs/page.tsx` separately to serve `/docs`.",
      "At each position a literal wins before a single parameter, then a catch-all. Two patterns that differ only by the parameter name conflict. Move one under another literal path. A public file wins over a dynamic route."
    ] },
    { title:"Read the URL once", text:[
      "One trailing slash is optional by default. Repeated slashes, dot segments, invalid escapes, backslashes and encoded slashes are refused. The matcher decodes each segment once. Browsers may normalize a URL before sending it.",
      "Query strings do not choose a file. Read them through `new URL(request.url).searchParams`. Use `history.replaceState(history.state, \"\", url)` to keep a local filter shareable without dropping the current history identifier."
    ] },
    { title:"Keep a layout", text:[
      "Export a default component accepting `children` in `app/layout.tsx`. A nested `layout.tsx` wraps only its subtree. Shared layouts remain mounted on client navigation. Vessel supplies the HTML document. Put a `title` element in the page.",
      "Use `Link` from `vessel-react` for pages. It renders an ordinary anchor. Modified clicks open normally. After matching, the browser can fetch route code, styles and data together. On a large site, focus or hover may first fetch a small route map. It does not run a loader. Browser history restores scroll. Keep important page state in the URL."
    ] },
    { title:"Handle a request", text:[
      "Save the file below. Open `/api/records?q=Blue`. A handler takes a Web Request plus a second argument with `params`. It returns a Web Response. Export GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS. GET also supplies HEAD unless overridden. Without an explicit OPTIONS handler, Vessel answers OPTIONS with 204 and an Allow header. Unsupported methods receive 405 with Allow."
    ], examples:[code(samples.api,"app/api/records/route.ts")] },
    { title:"Style the page", text:[
      "Import plain CSS in a layout, or import a `*.module.css` file and use its class names on the component. Link a file in `public/` from the root. The URL of `public/mark.svg` is `/mark.svg`. Only put files there that everyone may read."
    ] },
    { id:"catch-all", title:"Add a catch-all route", text:[
      "Save this page and open `/docs/guides/routing`. You should see `guides / routing`. The second type argument in `LoadContext<never, \"slug\">` names the parameter that holds the array.",
      "Both the Blood and Node.js servers match new paths on request. For [static export](/deployment#export), `generateStaticParams()` lists the paths to build. This example exports `/docs/intro` and `/docs/guides/routing`. The [standalone build](/deployment#part-4) rejects catch-all routes."
    ], examples:[code(samples.catchAll,"app/docs/[...slug]/page.tsx")] },
    { id:"redirects", title:"Set redirects and error pages", text:[
      "Create the [catch-all page](#catch-all) above, then save this file beside `package.json`. Visit `/old/guides/routing?q=blue`. The server redirects to `/docs/guides/routing?q=blue` and the same heading appears.",
      "The first matching redirect runs before slash rules, public files and pages. Set `permanent` to true for 308 or omit it for 307. Use `trailingSlash` to add (`always`) or remove (`never`) the final slash. The default `ignore` accepts either form."
    ], examples:[code(samples.routing,"vessel.config.json")],
      after:"Use `app/404.tsx` for missing pages and `app/error.tsx` for unexpected page failures. Each exports a default component receiving `ErrorPageProps`. Read `data.status`, `data.title` and `data.detail`. The root layout wraps the component. Leave out `load`. [Compare routing support across builds](/deployment#builds)." }
  ],
  "/data":[
    { id:"loaders", title:"Run a server loader", text:[
      "Create the file below and visit `/hello/Emi`. Vessel runs `load` on the server and passes the result to the component as `data`. TypeScript infers its shape through `PageProps<typeof load>`. Click Add a star to update the counter in the browser.",
      "Import components and types from `vessel-react`. Server utilities such as `invalidate` live in `vessel-react/server`. Keep credentials in server code. The browser can read every field you return.",
      "For build mode, use `import.meta.env.DEV` or `import.meta.env.PROD` as booleans. Both `import.meta.env.MODE` and `process.env.NODE_ENV` give you `development` or `production`. Read each field directly. Vessel replaces these expressions at compile time. Read private variables inside `load` or a route handler."
    ], examples:[code(samples.hello,"app/hello/[name]/page.tsx")],
      after:"Try the [record picker](/example) or [download the example](/record-picker.zip). Extract the ZIP into `my-app` and visit `/example` with the dev server running." },
    { id:"part-1", title:"Start with a small catalog", text:[
      "Make the following two files in a generated app. The catalog stands in for a database. Keep database drivers and file access in a module named `*.server.ts`.",
      "The compiler removes the named loader and its exclusive dependencies before resolving browser imports. A shared helper or a top-level side effect can also run in the browser. Move private initialization behind the loader boundary."
    ], examples:[code(samples.catalog,"lib/catalog.server.ts"),code(samples.page,"app/page.tsx")] },
    { id:"part-2", title:"Follow the data", text:[
      "Open the page source. The records are already in the HTML. Hydration reads the same snapshot, so the initial loader runs once. Type Blue and React filters the list in memory. Add the detail page in Caching to open a record.",
      "Change `title` to `name` in the query result, then run `npm run check`. TypeScript points to each use of `title` because the component infers its props from `PageProps<typeof load>`. Restore `title` before continuing."
    ] },
    { id:"part-3", title:"Try a real query", text:[
      "In an unmodified starter, save this one file as `app/crate/page.tsx`. It reuses the starter stylesheet. Node’s built-in SQLite creates three records in memory for each request. The driver and SQL stay in the loader. Node 22 prints an experimental warning.",
      "Open `/crate`, type `i` and leave it there. Change `DESC` to `ASC` in the SQL. After Rain should jump ahead of Melt Index while the search stays put. Follow Back to the starter, then go Back in the browser. The filter returns from the URL.",
      "View source on `/crate?q=i`. The two matches appear in the HTML. The public JSON also contains Blue Hour. Inspect the JS responses for `node:sqlite` and `SELECT title`. Neither belongs there. Run `npm run explain -- '/crate?q=i'` from the app to see which chunks the build includes for this route. Use the browser’s Network panel to see what it downloaded.",
      "Rename `year: Number(r.year)` to `released: Number(r.year)` and run `npm run check`. The old `r.year` in JSX now fails. Change it to `r.released` and check again."
    ], examples:[code(samples.crate,"app/crate/page.tsx")] },
    { id:"part-4", title:"Treat the result as public", text:[
      "Return only the fields the current visitor may see. Anyone receiving a response can read the entire snapshot, including properties the component never displays. Never return credentials, database handles or private notes.",
      "Use strings, finite JSON numbers, booleans, null, arrays and plain objects. Convert dates to strings and large integers to decimal text. Vessel rejects cycles, undefined, non-finite numbers, negative zero, getters and class instances.",
      "For a list, return an array with a value at every index and no extra properties. Use `null` for an empty slot or filter out missing rows. If validation fails, [run the dev server with debug output](/debugging#errors) and check the terminal for the field path, such as `data.records[2].price`."
    ] },
    { id:"part-5", title:"Choose a status and headers", text:[
      "Throw `new Response(null, { status: 404 })` for an absent record. For a redirect, throw a Response with status 303 and a Location header. Set headers on the loader context. Append each Set-Cookie separately. Page responses use private, no-store. API handlers can set their own policy.",
      "Read cookies and authorization from the Request only on private loaders. Use `request.signal` to cancel ongoing work after a client disconnect or deadline."
    ] },
    { id:"forms", title:"Save a preference without JavaScript", text:[
      "In a new app, save this as `app/preferences/page.tsx`. The server reads a cookie in `load` and writes it in `action`. The browser submits an ordinary form to the same URL. This route needs a server and cannot be statically exported.",
      "Run `npm run build`, then `npm run explain -- /preferences`. Look for `HTML only` and `0 B JS`. Run `npm start` and open `/preferences` directly with JavaScript disabled. Click `Use list` and reload. The preference stays in the cookie.",
      "A successful save redirects with status 303. Validation errors return status 422 and appear in `actionData`. Check permissions and validate input on the server before changing any user data."
    ], examples:[code(samples.preferences,"app/preferences/page.tsx")],
      after:"Both `load` and `action` run on the server. Treat `actionData` and the loader result as visible to the visitor. Never return a session token or credentials. See [Browser JavaScript](/rendering) to inspect what the page sends." },
    { id:"submissions", title:"Handle a submission", text:[
      "Use `<form method=\"post\">` for a same-page write. The handler receives `request`, `params`, `headers` and `formData`. The last is a `URLSearchParams`. Use `getAll` to detect duplicate values. Authenticate the caller, authorize the specific change and validate every field before writing.",
      "Actions accept same-origin POSTs with up to 4,096 fields and a [body limit](/deployment#part-3) of 1 MiB by default. Vessel checks `Origin` or, if it is absent, a matching `Referer`. Set [VESSEL_ORIGIN](/deployment#part-3) behind a proxy. Use a separate `route.ts` for JSON and webhooks.",
      "To upload a file on the regular server, add `export const multipart = true`, type the action argument as `MultipartActionContext` and use `<form method=\"post\" encType=\"multipart/form-data\">` with `<input type=\"file\" name=\"photo\" />`. Read `formData.get('photo')`. Check that it is a `File`, then validate its size and contents. Use `getAll` for multiple files. Store private files outside `public/`.",
      "Return nothing to redirect to the same URL, or return a same-origin redirect. Return an object with a nonempty `error` string for a validation failure. Vessel runs the loader again and passes the error object as `actionData`. For a page with no loader, type the props as `PageProps<undefined, typeof action>`.",
      "A fully hydrated page can preserve component state and focus during a same-page submission. Read `pending` to disable repeat clicks and show progress. Native forms work before hydration too. Design retryable writes to tolerate duplicates, for example by enforcing a unique constraint."
    ] }
  ],
  "/rendering":[
    { id:"direct", title:"Check a production visit", text:[
      "All three modes render React on the server. On a direct visit, `html` sends no browser scripts, `islands` starts React only for independent controls and `full` hydrates the page and its layouts. Vessel selects the mode per route at build time.",
      "Try the following pages in a [new app](/start). Run `npm run build` and `npm start` after adding them. Open each URL directly in a new tab. Development includes React for live edits. Following a Vessel `Link` can reuse an existing React tree and load a page module even when a direct visit would send no scripts."
    ] },
    { id:"html", title:"Start with HTML", text:[
      "Save this page as `app/plain/page.tsx`. It needs only a heading and a native link to the next example. View source at `/plain`. The document contains the heading and link without a router, hydration data or a script tag.",
      "A script-free page can still read changing data on every request. Try the [preference form](/data#forms) to save a cookie and render the new value with JavaScript disabled. Static export is a separate choice. It cannot run a server action."
    ], examples:[code(samples.plain,"app/plain/page.tsx")] },
    { id:"islands", title:"Add one interactive control", text:[
      "Create `app/about/page.tsx`. The vote button uses state. The article and heading stay outside its React root. Only the control needs React, React DOM and its browser code.",
      "Keep the control as the only child of a stable element such as `aside`. Pass simple values from the loader or literal props. Independent roots cannot share React context. If controls must coordinate, lift their state into the page or a shared layout."
    ], examples:[code(samples.vote,"app/about/page.tsx")] },
    { id:"full", title:"Keep a page interactive", text:[
      "A page can use hooks and event handlers directly. The starter at `/` uses this approach. An interactive layout, a shared provider or an import the compiler cannot verify can also keep the whole page hydrated.",
      "For a control that needs React, import `useHydrated` from `vessel-react`, call `const ready = useHydrated()` in its component and set `disabled={!ready}`. This prevents a first click from being lost while scripts load. Leave native links and server action forms usable immediately.",
      "Vessel checks the page, each parent layout and their dependencies. A layout that only displays markup and renders `children` once can still qualify for HTML. To opt into full hydration explicitly, put `\"use client\"` at the top of the page. The compiler still removes server handlers and their private dependencies."
    ] },
    { id:"streaming", title:"Stream a slower section", text:[
      "On the regular server, add `export const stream = true` to a page. In `load()`, await access checks and anything that determines the status or headers. Return a slower read as a top-level promise alongside the ready data. Pass `request.signal` to the read so a disconnect can cancel it.",
      "For example, return `{ title, book: getBook() }`. Show the title immediately and put the book component inside React `Suspense`. Read the promise with `use(data.book)` inside that component. Its fallback appears while the read is pending. The resolved value must be JSON data you can send to the browser.",
      "Direct visits stream HTML. Link navigation waits for the completed data. Streaming uses JavaScript to reveal each section and hydrates the full page. For a strict script policy, use the `nonce` supplied to an uncached document loader. Skip shared loader caching for deferred reads. Use the regular server instead of static export or standalone."
    ] },
    { id:"inspect", title:"Inspect the result", text:[
      "Run these commands from the app directory. Expect `HTML only` for `/plain` and `Vote` under Hydrate for `/about`. The starter at `/` keeps the full page interactive. With JSON output, look at `build.browser.mode`, `reason`, `widgets` and `wireBytesWithGzip`."
    ], examples:[shell("npm run build\nnpm run explain -- /plain\nnpm run explain -- /about\nnpm run --silent explain -- / --json")],
      after:"To verify the result in a browser, disable the network cache, reload the URL and filter requests by JS. [Compare a form with a counter](/benchmarks#delivery) on the same server-rendered record." },
    { id:"budget", title:"Set a JavaScript budget", text:[
      "After adding [the preferences page](/data#forms), merge this rule into `vessel.config.json`. It allows 100,000 initial JavaScript bytes per route and requires zero for `/preferences`. A single number applies to every route. For dynamic pages, use the exact route pattern, such as `/records/[slug]`.",
      "Vessel counts each initial external script response body once with gzip accepted. HTML, inline data, CSS, later imports and navigation requests are separate. Treat the budget as a build check and verify real transfers in your browser."
    ], examples:[code(samples.budget,"vessel.config.json")],
      after:"Try adding `\"use client\"` to the preferences page and building again. The build reports the offending route and preserves the previous working build. Remove the directive and rebuild." }
  ],
  "/cache":[
    { title:"Start fresh", text:[
      "By default each page request runs its loader. A route with no loader needs only a default component. Fingerprinted browser assets are immutable for a year in production. Ordinary public files require revalidation.",
      "After creating the catalog in Data & privacy, add this detail page. In a fresh session, follow the Blue Hour link twice within 60 seconds, returning to the catalog between visits. Run `npm run explain -- /records/blue-hour` to check for a cache hit. A browser reload can bypass the cache. A missing slug returns a real 404."
    ], examples:[code(samples.record,"app/records/[slug]/page.tsx")] },
    { title:"Opt into public data", text:[
      "Declare a literal `cache` object directly beside `load` with an integer duration from 1 to 86,400 seconds. A single renderer shares the validated result by route and complete request URL, including origin and query order. It still renders HTML for each visit.",
      "A shared loader gets a headerless Request. Cookie, Authorization, Range and any header outside a small set of ordinary browser headers bypass reuse. Explicit no-cache, no-store or max-age=0 also bypass reuse. Setting response headers prevents storage. Never opt in when data depends on identity, language, location or mutable globals. TypeScript cannot infer that contract."
    ] },
    { title:"Refresh the catalog", text:[
      "Import `invalidate` from `vessel-react/server` and call `invalidate()` in the API handler after a successful write. A successful page `action` also clears the renderer’s public loader cache. Action responses stay private. An older in-flight result cannot repopulate a cleared entry. Callers waiting on the same eligible miss share one load.",
      "The store holds up to 512 entries and 16 MiB. In production, Vessel can reuse a gzipped copy of public navigation data within that same budget. Check the Gzip row in [the request trace](/debugging#part-3) to see whether Vessel reused it.",
      "Expiry, eviction, a rebuild in development or a process restart also end reuse. Multiple replicas need their own coordination. Browser history and saved picks have separate lifetimes."
    ] }
  ],
  "/debugging":[
    { title:"Ask what happened", text:[
      "Start your app with `npm run dev` and open its home page. Run these commands in a second terminal inside the app. The first prints a report. The second returns the same information as JSON.",
      "For another page, replace `/` with the exact path you visited. Quote the path if it includes a query, as in `npm run explain -- \"/weather/Oslo?units=F\"`."
    ], examples:[shell("npm run explain -- /\nnpm run --silent explain -- / --json")] },
    { title:"Read build facts first", text:[
      "For [production JavaScript](/rendering#inspect), rebuild first and inspect `build.browser`. Check `mode` and `reason` before optimizing a component. For a failed `maxInitialJsBytes` check, inspect the build error. The last successful build is still on disk.",
      "The winning file and layouts explain routing. The server list shows loader-only app dependencies. Chunk sizes are gzip estimates. Page-only counts initial JavaScript used by just that route. The largest app input is measured before compression. Large route maps can have deferred sections. A static path shows file facts.",
      "After a change, compare the total gzip difference with the largest growing input. The import chain shows how it reached this page. Input sizes are measured before compression and can overlap across pages. Move work into `load` when the component needs only its result."
    ] },
    { title:"Then read the observation", text:[
      "With `npm run dev` or `npm start`, an observation describes a handler for the exact request target and build. Empty means there was no matching local trace. Reply counts the body prepared for delivery, the decoded representation and the public JSON before HTML escaping. Never add these overlapping sizes. Vessel stores no raw query, body or cookie. Inspecting a trace never sends a request.",
      "Routing is the adapter’s selection time. Blood ingress includes scheduling and transfer until Node receives the request. Return transfer is unmeasured. Handler includes setup, the loader or cache wait and render. Those rows overlap. For compressed pages and navigation data, Gzip shows the time after the handler and whether Vessel reused compressed public data. A dash marks unavailable data.",
      "A request with a Cookie header bypasses public loader caching. Try the same link in a fresh private window to compare. A 504 names the phase stopped by the deadline. If an API producer failed after writing headers, the original status remains visible alongside an interrupted stream notice."
    ] },
    { title:"Fix a broken edit", anchor:"errors", text:[
      "In development, the error dialog highlights the failing line when source is available. Choose `Wrap lines` to read a long line or expand `Call stack` to trace the error through your app. Framework calls are grouped separately.",
      "Choose `Copy error` for the details or the copy icon beside the filename for just the location. Review browser errors before sharing them. They can include values from your app.",
      "Press `Esc` to minimize the dialog. Select the error count to reopen it. When several errors appear, use the left and right arrow keys to move between them. Save your fix and Vessel retries automatically.",
      "For a broken import or syntax error, check the file and line in the dev overlay or terminal. A server-only import error lists the import chain in the terminal. Move private code into `load` and pass public data to the component. For a route conflict, change a literal segment.",
      "If `load()`, `action()`, an API handler or a component fails on the server, the dev terminal shows the failing step and the first app location it can resolve. For `ECONNREFUSED`, check the service address and whether it is running.",
      "To see the first line of the exception message, stop the server and run `npm run dev -- --debug`. Reproduce the failure in a private terminal. Messages can contain secrets. Restart without `--debug` before sharing logs. The flag works only in development and keeps these messages out of browser responses and request traces.",
      "Save again to retry. A failed production build keeps the previous release. Unexpected production errors omit source locations, exception text and stack traces.",
      "Above 32 routes, dev compiles pages and handlers on first use. Their first visit can take longer and discover an import error. Explain marks unvisited routes as uncompiled. A production build always checks the whole app."
    ] }
  ],
  "/deployment":[
    { title:"Choose a host", anchor:"builds", text:[
      "For server-rendered pages, loaders and API routes, deploy the starter to [Vercel](#vercel). If your app needs Node.js APIs or native addons, run the regular server on [Render](#render) or [Railway](#railway).",
      "For pages you can generate at build time, [export a static site](#export) for [Netlify](#netlify) or [Cloudflare Pages](#cloudflare-pages). The animation, theme switch and star counter run in the browser.",
      "The regular server supports every routing feature below. The [standalone executable](#part-4) supports fixed routes and single-segment parameters."
    ], comparison:{
      headings:["Routing","Server","Static","Standalone"],
      rows:[
        ["[slug]","Yes","Listed paths","Yes"],
        ["[...slug]","Yes","Listed paths","No"],
        ["Redirects","Yes","At host","No"],
        ["Trailing slash rules","Yes","At host","No"],
        ["Custom error pages","Yes","HTML files","No"]
      ]
    }, after:"Vessel is in alpha. Use test data and keep the server behind the host’s HTTPS proxy. Review the [server settings](#part-3) before taking traffic." },
    { id:"vercel", title:"Vercel", text:[
      "Push your app to GitHub with `Dockerfile.vercel`, `.dockerignore`, `.vercelignore` and `package-lock.json`. In [Vercel](https://vercel.com/new), import the repository. Set Root Directory to the folder containing `package.json` and `Dockerfile.vercel`. Use `my-app` if you committed the whole folder.",
      "Select the Container preset if Vercel asks. Leave build and output overrides off, then select Deploy. The starter runs the [regular build](#part-2). Blood serves requests on port 80 by default. Node.js runs React, loaders, actions and API handlers.",
      "The [Vercel Container runtime](https://vercel.com/docs/functions/runtimes/container) is in beta. Set `VESSEL_ORIGIN` to your public HTTPS origin for form submissions. Keep runtime packages in `dependencies` and persistent data outside the container. If an older Dockerfile passes `--standalone`, replace it with the new starter file to use Node.js.",
      "An older starter with `vercel.json` set to `npm run export` will keep deploying static files. To switch, generate a fresh starter with `npx create-vessel-app@latest sample --no-install`. Copy its three container and ignore files beside your app’s `package.json`, remove the old static build and output settings, and change the Vercel preset to Container. Keep any unrelated custom rules.",
      "To deploy without Git, run the [Vercel CLI](https://vercel.com/docs/cli/deploying-from-cli) from the app root. For a static deployment instead, drag the [exported folder](#export) onto [Vercel Drop](https://vercel.com/drop)."
    ], examples:[shell("npx vercel@latest deploy")],
      after:"Open the deployment and click Add a star. The CLI publishes a new project’s first deployment to production. Later deployments are previews by default. Use `--prod` for production updates." },
    { id:"export", title:"Export a static site", text:[
      "The current npm starter includes `npm run export`. Run it from the app folder to generate public files in `dist/`. Fixed pages without loaders export automatically. For a fixed page with a public loader, add `export const prerender = true`. The loader’s result appears in the HTML.",
      "For dynamic pages, export `generateStaticParams()` and return an array with one object per path. Use `{ slug: \"blue-hour\" }` for `[slug]` or `{ slug: [\"guides\", \"routing\"] }` for `[...slug]`. Each [catch-all entry](/routing#catch-all) needs a non-empty array of segments.",
      "If each path waits on an independent data fetch, try `npm run export -- --concurrency 4`. Vessel renders one path at a time by default. Choose a limit from 1 to 16 that fits your data source. Vessel finishes each route before starting the next.",
      "Configure redirects and trailing slash rules on the static host. If you define `app/404.tsx` or `app/error.tsx`, Vessel writes `404.html` or `500.html` respectively. Configure the host to serve each file with its matching HTTP status.",
      "For a static feed, export `prerender = true` and a single GET in `app/rss.xml/route.ts`. Return a 200 response with only a Content-Type header. Set `VESSEL_ORIGIN` to supply a public origin for build-time requests. Exported pages hydrate in place and use ordinary links between documents."
    ], examples:[shell("npm run export")],
      after:"Check for `dist/index.html` and `dist/_bless/`. Upload only `dist/` to a static host. Keep both `dist/` and `.vessel/` out of Git. The [Quick start weather page](/start#part-3) needs a server because it reads the request query and sets a response header." },
    { id:"older-starters", title:"Older starters", text:[
      "Check `scripts.export` in `package.json`. If it runs `vessel export`, you already have the current setup. If it runs `node scripts/export.mjs`, commit that file with your app. The older script supports only fixed pages without loaders.",
      "For an older starter without an export command, such as 0.2.0-alpha.2, [download the static export files](/vessel-static-export.zip). Unzip `scripts/export.mjs` and `vercel.json` beside `package.json`. Merge any existing Vercel settings. Add `\"export\": \"node scripts/export.mjs\"` inside `scripts` in `package.json` and commit the changes."
    ] },
    { id:"netlify", title:"Netlify", text:[
      "Open [Netlify Drop](https://app.netlify.com/drop) and drag in the [exported folder](#export). Open the assigned `.netlify.app` URL and try the theme switch.",
      "To update the same site, run `npm run export` again. Open the project’s Deploys page and drop the new `dist` folder into the [manual deploy area](https://docs.netlify.com/deploy/create-deploys/#drag-and-drop)."
    ] },
    { id:"cloudflare-pages", title:"Cloudflare Pages", text:[
      "Run these commands from `my-app` after [exporting the starter](#export). Choose a project name and production branch when Wrangler prompts you. Run the deploy command from that branch."
    ], examples:[shell("npx wrangler login\nnpx wrangler pages project create\nnpx wrangler pages deploy ./dist")],
      after:"Visit the `.pages.dev` URL. Repeat the last command after each export. If you later want Git integration, create a new Pages project. [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) projects can’t switch to Git." },
    { id:"render", title:"Render", text:[
      "Create a [Web Service](https://render.com/docs/web-services) and connect your GitHub repository. Select Node and use Node.js 22.18 or later. Enter the commands below in the build and start fields. The build includes TypeScript from the starter’s development dependencies."
    ], examples:[shell("npm ci --ignore-scripts --include=dev --include=optional && npm run build", "Build command"), startService],
      after:"Select Deploy Web Service. Set `VESSEL_ORIGIN` to the assigned HTTPS origin, such as `https://my-app.onrender.com`, and redeploy. Open a dynamic route in a new tab and refresh it." },
    { id:"railway", title:"Railway", text:[
      "In a new Railway project, choose Deploy from GitHub repo and select your app. Railpack installs the dependencies. Use Node.js 22.18 or later and set the [build and start commands](https://docs.railway.com/builds/build-and-start-commands) in the service settings."
    ], examples:[shell("npm run build", "Build command"), startService],
      after:"After deployment, open [Public Networking](https://docs.railway.com/networking/public-networking) and select Generate Domain. Set `VESSEL_ORIGIN` to the resulting HTTPS origin and deploy the changes. If the domain returns a 502, check that the server listens on `0.0.0.0` and the port Railway supplies." },
    { id:"part-2", title:"Choose an engine", text:[
      "Run `npm run build` to create the private server build in `.vessel/build/`. Use `npm start` to serve it. For a hosted service, push the app and `package-lock.json` to GitHub and set the service root to the folder containing `package.json`.",
      "Blood serves static files directly and matches requests such as `/records/blue-hour` to their routes. In a regular production build it sends page requests to a separate Node.js process that runs the loaders and renders React. Vessel bundles Blood for Apple silicon Macs and glibc Linux on ARM64 and x64. Blood is experimental. Keep it on a trusted network behind a mature proxy.",
      "If the first request after a few idle seconds sometimes returns a 502 on Blood, [upgrade Vessel](/start#upgrade) and restart the server. Starting in alpha.16, Blood manages the idle timeout on its connection to the renderer. Active request deadlines stay in place.",
      "For the direct Node adapter, use `npm start -- --engine node`. Both listeners use the same build. There is no automatic switch. A running process keeps its own release when a new build succeeds. Start a new process to serve the update."
    ], examples:[shell("npm run build\nnpm start", "Local production server")] },
    { id:"part-3", title:"Server settings", text:[
      "Vessel reads the `PORT` environment variable supplied by your host. For example, `PORT=4000 npm start` listens on port 4000. The `--port` flag (or `-p`) overrides `PORT`. If the requested port is busy, startup fails. With neither option set, Vessel tries each port in order starting at 3000.",
      "Ship `.vessel/build`, the project manifest, production dependencies and any files your loader reads itself. Make `.vessel` writable for local process state. If your app writes to a SQLite file, put it on persistent storage so replacing the container preserves the data.",
      "If your app sees a local HTTP address behind an HTTPS proxy, set `VESSEL_ORIGIN` in the server environment and restart. Use the public origin, such as `https://records.example` or `https://records.example:8443`, without a path. The same setting works with Node, Blood and standalone executables.",
      "Use `new URL(request.url).origin` in a loader or route handler to read that origin. For an absolute link, use `new URL('/orders', request.url)`. Vessel removes incoming `Forwarded`, `X-Forwarded-*` and `X-Real-IP` headers. Shared loaders receive no request headers, so use the URL there too.",
      "Terminate TLS and validate the public hostname at the proxy. Forward the correct Host and strip untrusted forwarding headers.",
      "By default, Vessel buffers up to 1 MiB per request. The server allows nine seconds for the first byte. Each nonempty response chunk renews the nine-second idle timeout. A stalled response gets a 504 before headers, or an interrupted stream after headers. Pass `request.signal` to upstream requests.",
      "Set `VESSEL_MAX_BODY_BYTES`, `VESSEL_REQUEST_TIMEOUT_MS` and `VESSEL_STREAM_IDLE_TIMEOUT_MS` before starting dev or production. Blood allows smaller limits. With `--engine node`, raise the body limit to at most 64 MiB and either timeout to at most 3600000 ms. Each renderer reserves up to 64 MiB of incoming bodies in total. Upload larger files directly to object storage.",
      "For example, `VESSEL_MAX_BODY_BYTES=8388608 VESSEL_REQUEST_TIMEOUT_MS=30000 npm start -- --engine node` accepts 8 MiB and waits up to 30 seconds for the first byte. Check the proxy and hosting limits too. Standalone keeps the default settings and a 60-second native ceiling."
    ] },
    { id:"part-4", title:"Build one executable", text:[
      "The standalone build rejects catch-all routes, redirect rules, non-default `trailingSlash` settings and custom `app/404.tsx` or `app/error.tsx` pages. If you use any of these, run `npm run build` and `npm start` with a [regular server](#part-2).",
      "The experimental executable packages Blood, V8, routes, browser code and public assets. Use Node.js and npm to build it. The target machine needs compatible system libraries and no Node installation. Use the regular server for native Node addons or unsupported Node APIs.",
      "The first standalone build downloads and verifies the runtime for the selected target. Normal installs skip these downloads. To prepare for an offline Linux build, run `npx vessel runtime --target linux-x64` while connected, then build with `--standalone --target linux-x64 --offline` after installing dependencies.",
      "Stop the server with Ctrl-C, then run these commands in `my-app`. For a different project name, use the path printed by the build. Keep secrets and writable data outside the executable.",
      "Add `--target linux-arm64` or `--target linux-x64` to the build command to target a glibc Linux host. The Apple silicon build needs macOS and `codesign`."
    ], examples:[shell("npm run build -- --standalone\n./dist/my-app --host 127.0.0.1 --port 3000")] }
  ],
  "/benchmarks":[
    { id:"delivery", title:"JavaScript on the first visit", study:"scripts", text:[
      "Vessel `0.2.0-alpha.13` sent no scripts for a record page with a Save form. Adding a React counter brought the external scripts to 70,447 bytes, 48.6% less than the same page in Next.js App Router `16.5.3`. All three Vessel servers delivered the same script sizes.",
      "Both apps read a cookie and query SQLite. Both submit the same native form to `POST /pick`. The test saves and removes a record, checks the count after each redirect and clicks the counter when scripting is enabled. This compares page delivery. It does not time Vessel actions or Next.js Server Actions."
    ], after:"We made 96 visits in fresh Chrome 159 contexts across two runs. Each page and server had six visits with JavaScript enabled and six with it disabled. All forms worked in both cases. [Try an HTML-only form](/data#forms) or [hydrate a single control](/rendering#islands)." },
    { id:"requests", title:"Reading the saved record", study:"timing", text:[
      "With 16 clients, standalone Vessel served 27,820 pages per second in the first run and 21,164 in the repeat. Background work varied on the shared Apple M4 Pro. The default Blood and Node server also changed places with Node alone at one client. Compare whole servers within each run. These results cannot isolate the effect of Blood.",
      "We timed complete, uncompressed form pages over reused local connections on December 25, 2026 (UTC). Readers alternated between anonymous and saved visits. We excluded writes, TLS and CDN caching. Each cell is the median of eight rounds with 192 warmups and 1,536 timed reads per server and client count."
    ], after:"The tests ran on macOS ARM64 with Node.js 22.18.0. Both apps installed React 19.3.1. Next.js also bundles a React canary. Standalone Vessel used Blood and one V8 worker. The default server used Blood for HTTP and Node.js to render React." },
    { id:"package", title:"SDK download size", study:"package", text:[
      "The compressed `vessel-react` package shrank by 98.4%. The SDK now fetches a separate platform runtime for a standalone build. The size below excludes dependencies, the generator and that optional download. It measures what the developer downloads from npm. Browser JavaScript is a separate measurement."
    ], after:"[Upgrade an app](/start#upgrade) · [Choose a deployment](/deployment)" },
    { id:"part-1", title:"Fresh React HTML on Linux", table:"linux", text:[
      "In the earlier 100-page catalog test with 32 concurrent clients, standalone Vessel `0.2.0-alpha.1` had 95.5% lower median response time (p50) than Next.js App Router. The median time to receive the full response was 0.69 ms for Vessel and 15.27 ms for Next.js. Vessel had a lower p50 in all 12 rounds.",
      "Vessel also used 94.6% less CPU time per request and 88.6% less resident memory across the server processes. At p95, response times were 1.19 ms for Vessel and 24.21 ms for Next.js.",
      "On December 24, 2026, we tested a 100-page React catalog in a Linux ARM64 virtual machine on an Apple M4 Pro. Each request rendered fresh HTML with a unique ID. Each client checked the response before sending another request."
    ] },
    { id:"part-2", title:"Explore the trials", explorer:true, text:[
      "Pick a workload, a measurement and a comparison server. Select a round to see the individual results. The bars default to each server’s median. The paired change compares the two servers within each round before taking the median.",
      "The lead changes with the workload. On macOS at 32 clients, TanStack Start handled more JSON requests per second, and React Router’s Node adapter served more large SVGs. The separate Next.js Pages Router run used the same standalone executable."
    ] },
    { id:"part-3", title:"Fresh React HTML on macOS", table:"ssr", text:[
      "On macOS, median response time was 0.86 ms for Vessel and 14.21 ms for Next.js App Router. Vessel served 33,388 requests per second and Next.js served 2,214. Each row summarizes the same 12 rounds on macOS."
    ] },
    { id:"part-4", title:"Signed-in record shop", table:"shop", text:[
      "Each shopper searched the catalog, opened record pages, saved a record and removed it. Every ten requests included six fresh pages, two JSON reads and two SQLite writes. Each client had its own session. The test checked its final saved list against the database.",
      "Both Next.js routers ran in this study. The Pages Router used `getServerSideProps` for HTML. Both used an App Router handler for JSON."
    ] },
    { id:"part-5", title:"Preview on a shared Mac", table:"preview-overlap", text:[
      "We repeated the shop test with the 0.2.0-alpha.2 standalone preview. A separate Linux x64 test ran on the same Mac. Compare servers within this table. The different background load makes it unsuitable for measuring the change between releases."
    ] },
    { id:"part-6", title:"How we measured", download:true, text:[
      "The main studies used a local Vessel 0.2.0-alpha.1 build, Next.js 16.5.3, TanStack Start 1.170.3 with Nitro and React Router 8.5.5. React Router Serve and the Node adapter used the same application build. Projects pinned React 19.3.1. Next.js App Router bundled its own React canary.",
      "Vessel ran Blood with one embedded V8 worker. Other production servers ran on Node.js 26.15.1. The Node.js 22.18.0 client ran on the same 14-core M4 Pro with macOS 26.6.2. Linux tests ran in an ARM64 virtual machine. The driver reused HTTP connections on loopback, without TLS or a CDN.",
      "Within each round, p50 and p95 measure how long it took 50% and 95% of requests to reach the last byte. The tables show the median of each measurement across rounds. We calculated the Linux reductions from the unrounded medians using Next.js App Router as the baseline.",
      "CPU time and resident memory (RSS) cover the server process tree. Summing RSS can count shared memory twice. The load generator shares the CPU with the servers and can limit throughput."
    ] },
    { id:"part-7", title:"Browser and development", text:[
      "For the browser timings, Chrome 159 opened the same record and clicked a counter across 12 fresh process launches per configuration. Navigation measures the next client-side page change.",
      "For the catalog’s initial JavaScript chart, we tested Vessel 0.2.0-alpha.6 in 12 fresh Chrome sessions per build after warming the server. We compressed each external script separately at gzip level 6 and added the sizes. The totals include React and app code but exclude inline scripts and HTTP headers.",
      "Build times cover eight runs with dependencies installed. The Vessel production build emitted a standalone executable. Development used Blood with Node.js. For each framework we measured 12 dev launches and 120 edits. Each edit had to preserve the counter, the search and the current document through two animation frames."
    ] }
  ]
}

export function guide(path:string) {
  const index = chapters.findIndex(c=>c.path===path)
  if (index<0 || !pages[path]) throw new Response(null,{status:404})
  const sections = pages[path].map((s,i)=>({ ...s, id:s.id ?? "part-"+(i+1) }))
  return { ...chapters[index], index, sections,
    trials:path==="/benchmarks" ? {
      release,
      frameworks: benchmarks.frameworks,
      studies: benchmarks.studies
    } : null }
}
