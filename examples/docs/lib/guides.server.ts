import samples from "./snippets.json" with { type: "json" }
import { releases } from "./releases.server.ts"
import { chapters, quickStart } from "./contents.ts"
import { migrationSections, type Topic } from "./migration.ts"

type Example = { file:string, source:string, terminal?:boolean, engine?:boolean }
type Comparison<Row extends string[]> = { label:string, headings:Row, rows:Row[] }
type Section = {
  id?:string, anchor?:string, divider?:boolean, paths?:[string,string][],
  title:string, text:string[], examples?:Example[], after?:string,
  prompt?:string, topics?:Topic[],
  comparison?:Comparison<[string, string, string]> | Comparison<[string, string, string, string]>
}
const shell = (source:string, file="Terminal"):Example => ({file,source,terminal:true})
const code = (source:string, file:string):Example => ({file,source})
const startService = shell("npm start -- --engine node --host 0.0.0.0", "Start command")
const latest = releases[0].version
const pages: Record<string,Section[]> = {
  "/start": [
    { id:"part-1", title:"Create an app", text:[
      "We recommend Node.js 22.24 or newer and npm 10+. Run these commands in your projects folder."
    ], examples:[{...shell(quickStart), engine:true}],
      after:"Open the URL printed in the terminal. You should see “Hello, world.” For an existing React app, [start with migration](/migration)." },
    { id:"part-2", title:"Make your first edit", text:[
      "Click Add a star twice. Open `app/page.tsx`, change `greeting` from `\"Hello\"` to `\"Welcome\"` and save. The heading and tab title update, and both stars stay."
    ], after:"Reloading clears the stars. To keep changes across visits, [save them on the server](/data#load-and-action)." },
    { id:"part-3", title:"Add your first route", text:[
      "Create `app/weather/page.tsx`. The folder name gives the page its URL."
    ], examples:[code(samples.weatherIndex,"app/weather/page.tsx")],
      after:"When the terminal shows “Updated”, open `/weather`. You should see “Weather”. [Getting a 404?](/debugging#new-route)" },
    { id:"part-4", title:"Check the route", text:[
      "In a second terminal, open the `my-app` folder and run these commands."
    ], examples:[shell("npm run explain -- /weather\nnpm run check")],
      after:"Look for `app/weather/page.tsx` in the output from `explain`. The second command checks your TypeScript for errors." },
    { id:"part-5", title:"Preview the production build", anchor:"production", text:[
      "Stop the dev server with Ctrl-C. Build the app, start it locally and visit `/weather` again."
    ], examples:[{...shell("npm run build\nnpm start"), engine:true}],
      after:"Ready to keep building? Switch back to `npm run dev` and [add a page for each city](/routing#part-2). To put the app online, see [Deployment](/deployment)." },
    { id:"part-6", title:"Installation options", anchor:"installation", divider:true, text:[
      "The CLI requires Node.js 22.18 or newer and npm 10+. [create-vessel-app](https://www.npmjs.com/package/create-vessel-app) installs React, TypeScript and [vessel-react](https://www.npmjs.com/package/vessel-react).",
      "To create the app in an empty folder, run `npx create-vessel-app@latest .` there and skip `cd my-app`.",
      "Omit the directory to enter a name at the prompt, or use `--yes` to accept `my-vessel-app`. Use `--no-install` to write the files without installing dependencies.",
      "If installation stops after creating the files, run `npm ci --ignore-scripts --include=dev --include=optional` inside the app. For a fully offline install, cache the generator and its dependencies first. The first `--offline` applies to npx and the second to the installer."
    ], examples:[shell("npx --offline create-vessel-app@latest my-app --offline")] },
    { id:"dev-server", title:"Server and port options", text:[
      "The default server, Blood, runs on Apple silicon Macs and glibc Linux on ARM64 or x64. If Blood is unavailable, run `npm run dev -- --engine node` for development and `npm start -- --engine node` after building. Selecting Node.js above updates both commands.",
      "Use `npm run dev -- --no-open` to skip opening the browser. By default, `vessel dev` and `vessel start` try ports starting at 3000 until one is free.",
      "Choose a port with `npm run dev -- --port 4000` or `PORT=4000 npm run dev`. The `--port` flag (or `-p`) overrides `PORT`. If that port is busy, startup fails. Use `--port 0` to let the operating system pick a free port."
    ] },
    { id:"upgrade", title:"Upgrade an existing app", text:[
      `Review the [changelog](/changelog) and stop the dev server. Run these commands in the folder that contains your app’s \`package.json\`. After the install, \`npx vessel --version\` should print \`${latest}\`.`,
      "If you’re upgrading from alpha.12 or earlier, check [which pages load JavaScript](/rendering#inspect). Test interactive controls on a fresh visit as well as after following a link."
    ], examples:[shell(`npm install --save-exact vessel-react@${latest}\nnpx vessel --version\nnpm run check\nnpm run build\nnpm run explain -- /`)],
      after:"Commit `package.json` and `package-lock.json` together. Restart the server with the new build. For [standalone deployments](/deployment#part-4), rebuild the executable. If you build offline, prefetch the target runtime while you’re still connected." }
  ],
  "/migration":migrationSections(samples),
  "/routing":[
    { id:"part-1", title:"Match a URL to a file", paths:[
      ["app/page.tsx","/"], ["app/weather/page.tsx","/weather"], ["app/weather/[city]/page.tsx","/weather/Oslo"], ["app/api/records/route.ts","/api/records"]
    ], text:[
      "Each folder under `app/` adds a segment to the URL. Use `page.tsx` for a React page and `route.ts` for an HTTP response such as JSON."
    ], after:"A page exports a React component as its default. Start with the [weather page](/start#part-3) or follow the example below on its own." },
    { id:"part-2", title:"Read path and query values", text:[
      "Create `app/weather/[city]/page.tsx`. Keep the brackets in the folder name. One file now handles `/weather/Oslo`, `/weather/Tokyo` and any other city.",
      "Visit `/weather/Oslo?units=F` after saving. You should see “Oslo (F)”. The server runs `load()` and passes its result to the component as `data`."
    ], examples:[code(samples.weather,"app/weather/[city]/page.tsx")],
      after:"The path supplies `params.city`. The query supplies `units`. Remove `?units=F` to see “Oslo (C)”. Save city changes only the button in this tab. To save on the server, [use an action](/data#forms)." },
    { id:"part-3", title:"Share a layout and link pages", text:[
      "Put shared UI in `app/layout.tsx`. Render `children` where each page should appear. A layout inside a folder wraps just those pages. Try this one with the [city page](#part-2)."
    ], examples:[code(samples.weatherLayout,"app/weather/layout.tsx")],
      after:"Open `/weather/Oslo`, then follow Tokyo. The heading changes to “Tokyo (F)” while the city links stay mounted. `Link` renders a regular anchor and supports client navigation. Vessel supplies the HTML document. Set the title with `<title>` in the page." },
    { id:"part-5", title:"Add styles and static files", text:[
      "Import plain CSS in a layout to share styles. For a component, import a `*.module.css` file and use its class names. Reference files in `public/` from the site root. For example, `public/mark.svg` is available at `/mark.svg`. Keep private files outside that folder."
    ] },
    { id:"part-4", title:"Return JSON from an API", text:[
      "To accept a form on the current page, [use an action](/data#forms). For a separate endpoint, export a function named after the HTTP method. It receives a Web `Request` and a second argument with `params`, and returns a `Response`."
    ], examples:[code(samples.api,"app/api/records/route.ts")],
      after:"Open `/api/records?q=Blue`. The JSON should include `Blue Hour`. Try `?q=Red` to get an empty list." },
    { id:"catch-all", title:"Match several path segments", divider:true, text:[
      "A catch-all folder such as `[...slug]` matches one or more segments. At `/docs/guides/routing`, `params.slug` is `[\"guides\", \"routing\"]`. Add `app/docs/page.tsx` separately to serve `/docs`.",
      "The second type argument in `LoadContext<never, \"slug\">` names the array parameter. Open `/docs/guides/routing` after saving this page. You should see “guides / routing”."
    ], examples:[code(samples.catchAll,"app/docs/[...slug]/page.tsx")],
      after:"A regular server matches new paths on request. For [static export](/deployment#export), `generateStaticParams()` lists the paths to build. The [standalone build](/deployment#part-4) rejects catch-all routes." },
    { id:"redirects", title:"Redirect URLs and handle errors", text:[
      "With the [catch-all page](#catch-all) in place, add these rules beside `package.json`. Visit `/old/guides/routing?q=blue`. The server redirects to `/docs/guides/routing?q=blue` and preserves the query.",
      "The first matching redirect runs before slash rules, public files and pages. Set `permanent` to true for 308 or omit it for 307. Set `trailingSlash` to `always` or `never` to enforce one form. The default, `ignore`, accepts either."
    ], examples:[code(samples.routing,"vessel.config.json")],
      after:"Use `app/404.tsx` for missing pages and `app/error.tsx` for unexpected failures. Each exports a default component receiving `ErrorPageProps`. Read `data.status`, `data.title` and `data.detail`. The root layout wraps the component. Leave out `load`. [Compare build support](/deployment#builds)." },
    { id:"matching", title:"Route types and matching rules", text:[
      "Use `LoadContext<\"city\">` for a single `[city]` folder. For two parameters, use a union such as `LoadContext<\"artist\" | \"slug\">`. Keep these names in sync with the folders.",
      "At each segment, Vessel tries a literal name first, then a single parameter, then a catch-all. A public file wins over a dynamic route. Patterns that differ only in parameter names conflict. Move one under another literal path.",
      "The matcher decodes each segment once. It rejects repeated slashes, dot segments, invalid escapes, backslashes and encoded slashes. Browsers may normalize a URL before sending it.",
      "A `route.ts` file can export GET, POST, PUT, PATCH, DELETE, HEAD or OPTIONS. GET also handles HEAD unless overridden. The default OPTIONS response is 204 with an Allow header. Unsupported methods return 405 with Allow."
    ] }
  ],
  "/data":[
    { id:"load-and-action", title:"One URL, two server functions", text:[
      "Export `load()` and `action()` from `app/todos/page.tsx`. Both handle requests to `/todos`. The HTTP method tells Vessel which function to call first."
    ], comparison:{
      label:"Requests to /todos",
      headings:["Request","Function","Purpose"],
      rows:[
        ["GET /todos","load()","List todos"],
        ["POST /todos","action()","Add a todo"]
      ]
    }, after:"A `<form method=\"post\">` submits to the current URL by default. You don’t need an `onClick` handler or a separate API route. After a successful save on the same page, Vessel runs `load()` again to show the updated list. [See the form example](#forms)." },
    { id:"loaders", title:"Read data with load()", text:[
      "Create this page and visit `/hello/Emi`. Vessel runs `load()` on the server and passes its result to the component as `data`. Return only fields this visitor may see."
    ], examples:[code(samples.hello,"app/hello/[name]/page.tsx")],
      after:"You should see “Hello, Emi”. Click Add a star. React updates the count in the browser. `PageProps<typeof load>` gives `data` the return type of your loader." },
    { id:"forms", title:"Save a change with action()", text:[
      "Save the file below as `app/preferences/page.tsx`. Open `/preferences`, click Use list and reload. The page remembers your choice because `action()` writes a cookie and `load()` reads it.",
      "The clicked button sends its `name` and `value` as `view=list`. Read them from `formData`. Check permissions and validate the submitted values before you write."
    ], examples:[code(samples.preferences,"app/preferences/page.tsx")],
      after:"This form works with JavaScript disabled. It needs a server to handle the POST, so it can’t be [exported as static files](/deployment#export). If you need a custom click handler, [submit with fetch](#without-form)." },
    { id:"submissions", title:"Show validation errors", text:[
      "Return an object with a nonempty `error` string, such as `{ error: \"Choose grid or list.\" }`. Vessel runs the loader again and returns status 422. The page receives the current `data` and the message in `actionData.error`.",
      "On success, return nothing to stay on the same page or return a same-origin redirect. A native form receives a 303 redirect. A fully hydrated page can refresh the data in place when there are no response headers or redirects.",
      "Use `pending` to disable the submit button while a hydrated page is saving. If there’s no loader, type the component props as `PageProps<undefined, typeof action>`."
    ] },
    { id:"part-1", title:"Read from a server module", text:[
      "Try this in a fresh starter. Create `lib/catalog.server.ts`, then replace the starter’s `app/page.tsx`. The catalog stands in for a database. Keep database drivers and credentials in server modules."
    ], examples:[code(samples.catalog,"lib/catalog.server.ts"),code(samples.page,"app/page.tsx")],
      after:"Open `/` and type Blue. Only Blue Hour should remain. [Add the record detail page](/cache#part-1) to make the links work." },
    { id:"part-2", title:"Check what reaches the browser", text:[
      "View the source of the catalog page. The records are already in the HTML. React reuses that data when it takes over in the browser, so the initial loader runs once. Filtering hides records the browser already received.",
      "Keep private fields out of `data` and `actionData`, even if the page never displays them. Vessel removes the loader and its exclusive imports from the browser build. Shared helpers and top-level code may still run in the browser."
    ], after:"Try the [record picker](/example) or [download the example](/record-picker.zip). Extract the ZIP into your app and visit `/example` with the dev server running." },
    { id:"part-4", title:"Return JSON values", divider:true, text:[
      "Use strings, finite numbers, booleans, null, arrays and plain objects. Convert dates to strings and large integers to decimal text. Vessel rejects cycles, undefined, non-finite numbers, negative zero, getters and class instances.",
      "Give every array index a value and omit extra properties. Use `null` for an empty slot or filter out missing rows. For the exact field path, such as `data.records[2].price`, [enable debug output](/debugging#details)."
    ] },
    { id:"part-5", title:"Set status and headers", text:[
      "For a missing record, throw `new Response(null, { status: 404 })` from `load()`. To redirect, throw a Response with status 303 and a Location header. Set response headers on the loader context. Append each Set-Cookie separately.",
      "Read cookies and authorization from `request` in a private loader. Use `request.signal` to cancel work after a disconnect or deadline. Page responses use `private, no-store`. [API handlers](/routing#part-4) can set their own policy."
    ] },
    { id:"without-form", title:"Submit without a form", text:[
      "A form is the simplest way to send a POST. You can also call `fetch()` from an `onClick` handler. To try it, open the [preferences page](#forms), choose Use grid and run this in the browser console."
    ], examples:[code('fetch("/preferences", {\n  method: "POST",\n  body: new URLSearchParams({ view: "list" })\n})',"Browser console")],
      after:"Reload to see “Current view: list”. By default, `fetch()` follows the redirect and receives the new HTML. It leaves the current page in place. In your handler, check the response status, display any errors and refresh the view on success. For a JSON response, [use a route handler](/routing#part-4)." },
    { id:"form-limits", title:"Form format and limits", text:[
      "By default, an action receives a URL-encoded POST and `formData` is a `URLSearchParams` object. Use `getAll` to detect duplicate values. Authenticate the caller and authorize each change. Make retries safe, for example with a unique database constraint.",
      "Actions accept up to 4,096 fields and a [body limit](/deployment#limits) of 1 MiB by default. Vessel checks Origin or, if absent, a matching Referer. Set [VESSEL_ORIGIN](/deployment#part-3) behind a proxy. For JSON or webhooks, use a [route handler](/routing#part-4)."
    ] },
    { id:"uploads", title:"Upload a file", text:[
      "On the regular server, add `export const multipart = true` to a page and use `MultipartActionContext`. Set the form encoding to `multipart/form-data`. Both multipart and URL-encoded submissions now give the action a `FormData` object.",
      "Save this page and visit `/upload`. Choose a small text file and click Count words. The action returns a count without storing the file. Try submitting with no file, then correct the error. This works with JavaScript disabled too."
    ], examples:[code(samples.upload,"app/upload/page.tsx")],
      after:"Use `getAll()` for multiple files. Enhanced forms warn before sending files that reach the [body limit](/deployment#limits). Leave room for other fields and multipart boundaries. Check permissions, size and contents before saving. Treat filenames and MIME types as user input. Keep private files outside `public/`. For large files, upload directly to object storage." },
    { id:"environment", title:"Environment variables", text:[
      "Read private variables inside `load()`, `action()` or a route handler. Keep shared server utilities in `*.server.ts` and pass only the result the visitor needs.",
      "For build mode, read `import.meta.env.DEV` or `import.meta.env.PROD` as booleans. Both `import.meta.env.MODE` and `process.env.NODE_ENV` give you `development` or `production`. Read each field directly so Vessel can replace the expression at compile time."
    ] },
    { id:"part-3", title:"Try a SQLite query", text:[
      "In an unmodified starter, save this file as `app/crate/page.tsx`. It uses the starter stylesheet and Node’s built-in SQLite. Each request creates three records in memory. Node 22 may print an experimental warning.",
      "Open `/crate`, type `i` and change `DESC` to `ASC` in the SQL. After Rain should move ahead of Melt Index while the search stays put. Follow Back to the starter, then go Back in the browser. The search returns from the URL."
    ], examples:[code(samples.crate,"app/crate/page.tsx")],
      after:"View source at `/crate?q=i`. Only two titles appear on screen, but the page data also contains Blue Hour. Check the browser’s JavaScript responses for `node:sqlite` and `SELECT title`. Both stay on the server." }
  ],
  "/rendering":[
    { id:"direct", title:"What runs in the browser?", text:[
      "On a direct visit, Vessel sends HTML rendered on the server. At build time it decides how much of the page needs React in the browser. Starting React on existing HTML is called hydration."
    ], comparison:{
      label:"JavaScript on a direct visit",
      headings:["Page","Mode","Hydration"],
      rows:[
        ["Plain article","html","None"],
        ["Article with a vote button","islands","The button"],
        ["Shared page state","full","The whole page"]
      ]
    }, after:"Try these examples in a [new app](/start). Check a production build because development includes JavaScript for live edits." },
    { id:"html", title:"Start with HTML", text:[
      "Create `app/plain/page.tsx`. This page only needs a heading and a link. On a direct production visit to `/plain`, the HTML contains both, with no script tag."
    ], examples:[code(samples.plain,"app/plain/page.tsx")],
      after:"An HTML-only page can still run a loader on every request. The [preference form](/data#forms) can even save a cookie. A [static export](/deployment#export) is different because it has no server to run actions." },
    { id:"islands", title:"Make one control interactive", text:[
      "Create `app/about/page.tsx`. Only the vote button needs state. Vessel starts React for this control and leaves the rest of the article as HTML."
    ], examples:[code(samples.vote,"app/about/page.tsx")],
      after:"Keep the control as the only child of a stable element such as `aside`. Pass simple values from a loader or literal props. Independent controls can’t share React context." },
    { id:"full", title:"Share state across the page", text:[
      "When controls must coordinate, lift their state into the page or a shared layout. Use hooks and event handlers directly, as the starter does at `/`.",
      "For a control that needs React, call `const ready = useHydrated()` and set `disabled={!ready}`. The hook returns false in the initial HTML and true once the component can handle input. Leave native links and server action forms usable immediately.",
      "An interactive layout, a shared provider or an import the compiler cannot verify can keep the whole page hydrated. A layout that only displays markup and renders `children` once can still qualify for HTML."
    ] },
    { id:"streaming", title:"Stream a slower section", text:[
      "On the regular server, set `export const stream = true` on a page. In `load()`, await access checks and anything that determines the status or headers. Return a slower read as a top-level promise and pass `request.signal` to the read.",
      "Open `/reading` directly. React shows the heading and fallback while the book is loading. The delay stands in for a database call. Each resolved value must be JSON data you can send to the browser."
    ], examples:[code(samples.stream,"app/reading/page.tsx")],
      after:"Link navigation waits for the completed data. Direct visits stream HTML and use JavaScript to reveal each section. The full page hydrates when the document finishes. For a strict script policy, use the `nonce` supplied to an uncached document loader. Deferred reads require a page without shared loader caching. Static export and standalone builds reject streamed pages." },
    { id:"inspect", title:"Check the production output", text:[
      "Run these commands from the app directory. Expect `HTML only` for `/plain`, `Vote` under Hydrate for `/about` and `full` for the unmodified starter at `/`."
    ], examples:[shell("npm run build\nnpm run explain -- /plain\nnpm run explain -- /about\nnpm run --silent explain -- / --json")],
      after:"Run `npm start`. Open each URL in a new tab, disable the network cache, reload and filter requests by JS. Following a Vessel `Link` can reuse an existing React tree and fetch code that a direct visit skips." },
    { id:"budget", title:"Set a JavaScript budget", divider:true, text:[
      "After adding [the preferences page](/data#forms), merge this rule into `vessel.config.json`. It allows 100,000 initial JavaScript bytes per route and requires zero for `/preferences`. Use a single number for one site-wide limit. For dynamic pages, use the exact route pattern, such as `/records/[slug]`.",
      "Vessel counts each initial external script response body once with gzip accepted. HTML, inline data, CSS, later imports and navigation requests are separate. Inspect `build.browser` in the JSON report for `mode`, `reason`, `widgets` and `wireBytesWithGzip`."
    ], examples:[code(samples.budget,"vessel.config.json")],
      after:"Put `\"use client\"` at the top of the preferences page to force full hydration. Run `npm run build`. The error identifies the route that exceeded the budget. Remove the directive and rebuild. [Compare the measured sizes](/benchmarks#delivery)." }
  ],
  "/cache":[
    { id:"part-1", title:"Cache a public record", text:[
      "By default, each page request runs its loader. Reuse the result only when every visitor can see the same data. Leave caching off for anything that depends on identity, language or location.",
      "First create the [catalog and home page](/data#part-1). Then add this detail page. The `cache` export lets Vessel reuse a record for up to 60 seconds."
    ], examples:[code(samples.record,"app/records/[slug]/page.tsx")],
      after:"Visit `/records/blue-hour` to see Blue Hour. An unknown slug should return HTTP 404." },
    { id:"part-2", title:"Check for a cache hit", text:[
      "Open the catalog in a fresh private window. Follow Blue Hour, go back to the catalog and follow the same link again within 60 seconds. Run this command from the app folder and look for a hit."
    ], examples:[shell("npm run explain -- /records/blue-hour")],
      after:"A cookie, an authorization header or a forced reload can cause a bypass. If you tried the [preferences form](/data#forms), clear the `view` cookie or use a fresh browser session before repeating the test. [Read the trace](/debugging#part-3)." },
    { id:"part-3", title:"Refresh after a write", text:[
      "A successful page `action()` clears the current renderer’s public loader cache. In a `route.ts` handler, import `invalidate` from `vessel-react/server` and call `invalidate()` after the write succeeds.",
      "An older request still in progress cannot put stale data back after invalidation. Entries also disappear on expiry, eviction, a development rebuild or a process restart. Coordinate invalidation separately across replicas."
    ], topics:[
      { id:"reuse", title:"What Vessel reuses", text:[
        "Declare a literal `cache` object beside `load` with an integer duration from 1 to 86,400 seconds. A renderer shares the validated data for a route and complete URL, including the origin and query order. Requests for the same missing entry can share one load. Vessel still renders each HTML response.",
        "A shared loader receives a request without headers. Cookies, Authorization, Range and nonstandard headers bypass reuse. Explicit no-cache, no-store and max-age=0 do too. Setting response headers prevents storage. Never depend on mutable globals in a shared loader.",
        "The store holds up to 512 entries and 16 MiB, including reusable compressed navigation data. The Gzip row in the [request trace](/debugging#part-3) shows whether the server reused it. Fingerprinted assets are immutable for a year in production. Ordinary public files require revalidation."
      ] }
    ] }
  ],
  "/debugging":[
    { id:"part-4", anchor:"errors", title:"Fix a broken edit", text:[
      "Open the file and line shown in the error dialog or terminal. Fix the first error and save. Vessel retries automatically.",
      "For a server error, check the dev terminal. It names the failing step, such as `load()`, `action()` or rendering, and the first app location it can resolve. A broken import includes the path through the modules that led to it.",
      "Choose Copy error to share the details or the icon next to the filename to copy just the location. Review the text first because browser errors can include values from your app. [Show more detail](#details) for server exceptions."
    ] },
    { id:"part-1", title:"Trace a request", text:[
      "Run `npm run dev` and visit `/`. In a second terminal inside the app, run the first command for a readable report or the second for JSON."
    ], examples:[shell("npm run explain -- /\nnpm run --silent explain -- / --json")],
      after:"Use the exact path and query you visited. For example, `npm run explain -- \"/weather/Oslo?units=F\"`. The command reads a local trace without sending another request." },
    { id:"new-route", title:"A new page returns 404", text:[
      "Check the file path first. The [weather page](/start#part-3) lives at `app/weather/page.tsx` and opens at `/weather`. For the [city page](/routing#part-2), keep the brackets in `[city]` and visit `/weather/Oslo`.",
      "New folders can take a few seconds to appear. Wait for “Updated” in the terminal and reload. If the server still hasn’t picked up the file, stop it with Ctrl-C and run `npm run dev` again. Use the new URL and run `npm run explain -- /weather` with the path you visited to confirm the matched file.",
      "If the wrong page loads, compare the URL with the [route patterns](/routing#part-1). Two folders that differ only in parameter names need distinct paths."
    ] },
    { id:"diagnose", title:"Common errors", text:[
      "If the browser imports server code, follow the import chain, move private work into a [server module](/data#part-1) and return only the data the component needs.",
      "If the trace is missing, visit the exact URL on the running build. If you rebuilt, restart the server and visit it again. An empty observation means Vessel found no matching local request.",
      "For `ECONNREFUSED`, check the service address and whether the service is running. For a 504, inspect the phase that reached its deadline."
    ] },
    { id:"part-2", title:"Inspect a production build", divider:true, text:[
      "Run `npm run build` before measuring [browser JavaScript](/rendering#inspect). Inspect `build.browser.mode` and `build.browser.reason`. If `maxInitialJsBytes` failed, check the build error. The previous successful build stays on disk.",
      "The report lists the winning route, its layouts and server-only dependencies. Page-only counts initial JavaScript used by just that route. Chunk sizes are gzip estimates. App input sizes are measured before compression and may overlap across pages.",
      "After a change, follow the import chain for the largest growing input. Move work into `load` when the component only needs the result. A production build checks the entire app. In development, apps with more than 32 routes can compile a page on its first visit."
    ] },
    { id:"part-3", title:"Read the request trace", text:[
      "An observation describes the matching request for the running build. Inspect `observed.status` and the cache decision first. Cookies bypass public loader caching. Follow the same link in a new private window to compare.",
      "Routing measures how long the adapter took to select a route. Blood ingress includes scheduling and transfer until Node receives the request. Handler includes setup, loader or cache wait, and rendering. These times overlap. The return transfer is unmeasured.",
      "Reply reports the prepared body, decoded representation and JSON before HTML escaping. The sizes overlap too. Gzip shows compression time and whether the server reused compressed public data. A dash means unavailable. An interrupted API stream can retain its original status."
    ] },
    { id:"details", title:"Inspect error details", text:[
      "Choose Wrap lines for a long line or expand Call stack to trace calls through your app. Press Esc to minimize the dialog. Select the error count to reopen it. Use the left and right arrow keys to move between errors.",
      "To see the first line of a server exception, stop the dev server and run `npm run dev -- --debug` in a private terminal. Reproduce the error, then restart without `--debug` before sharing logs. Messages can contain secrets.",
      "This flag works only in development. It keeps server exception messages out of browser responses and request traces. Traces omit raw queries, bodies and cookies. Unexpected production errors omit source locations, exception text and stack traces."
    ] }
  ],
  "/deployment":[
    { id:"part-1", title:"Choose how to deploy", text:[
      "If your app reads a request, saves a form or serves an API at runtime, use the regular server. It includes Node.js APIs and full routing support. Try the starter’s [Vercel](#vercel) container or run the server on [Render](#render) or [Railway](#railway).",
      "If you know every page and its data at build time, [export static files](#export) for [Netlify](#netlify) or [Cloudflare Pages](#cloudflare-pages). React controls such as the starter’s star counter still work in the browser.",
      "Use test data while Vessel is in alpha. [Compare build support](#builds) if you use catch-all routes, redirects or custom error pages."
    ] },
    { id:"vercel", title:"Vercel", text:[
      "Push the starter to GitHub with `Dockerfile.vercel`, `.dockerignore`, `.vercelignore` and `package-lock.json`. In [Vercel](https://vercel.com/new), import the repository. Set Root Directory to the folder containing `package.json` and `Dockerfile.vercel`.",
      "Use the [Container preset](https://vercel.com/docs/functions/runtimes/container). Leave build and output overrides off. Select Deploy, then open the deployed URL and click Add a star.",
      "The starter runs the [regular server](#part-2). Blood listens on port 80 by default. Node.js runs React, loaders, actions and API handlers. Set `VESSEL_ORIGIN` to your public HTTPS origin for form submissions. Keep runtime packages in `dependencies` and persistent data outside the container. If an older Dockerfile passes `--standalone`, replace it with the new starter file to use Node.js.",
      "Give slow operations a deadline. The Container preset can keep a request open after the browser disconnects. Pass `AbortSignal.any([request.signal, AbortSignal.timeout(5000)])` to a fetch that should stop after five seconds. Vercel’s [request cancellation setting](https://vercel.com/docs/functions/functions-api-reference#cancel-requests) applies to its Node.js runtime.",
      "Check `X-Bless-Cache` on the deployed URL. A protected preview can render a public page live because the proxy adds headers. Keep the privacy checks in place.",
      "To deploy without Git, run the [Vercel CLI](https://vercel.com/docs/cli/deploying-from-cli) from the app root. A new project’s first deployment goes to production. Later runs create previews unless you add `--prod`."
    ], examples:[shell("npx vercel@latest deploy")],
      after:"If your starter still publishes static files, [check the older starter settings](#older-starters)." },
    { id:"render", title:"Render", text:[
      "Create a [Web Service](https://render.com/docs/web-services) and connect your GitHub repository. Select Node and use Node.js 22.24 or newer. Enter the commands below in the build and start fields. The build includes TypeScript from the starter’s development dependencies."
    ], examples:[shell("npm ci --ignore-scripts --include=dev --include=optional && npm run build", "Build command"), startService],
      after:"Select Deploy Web Service. Set `VESSEL_ORIGIN` to the assigned HTTPS origin, such as `https://my-app.onrender.com`, and redeploy. Open a dynamic route in a new tab and refresh it." },
    { id:"railway", title:"Railway", text:[
      "In a new Railway project, choose Deploy from GitHub repo and select your app. Railpack installs the dependencies. Use Node.js 22.24 or newer and set the [build and start commands](https://docs.railway.com/builds/build-and-start-commands) in the service settings."
    ], examples:[shell("npm run build", "Build command"), startService],
      after:"After deployment, open [Public Networking](https://docs.railway.com/networking/public-networking) and select Generate Domain. Set `VESSEL_ORIGIN` to the resulting HTTPS origin and deploy the changes. If the domain returns a 502, check that the server listens on `0.0.0.0` and the port Railway supplies." },
    { id:"export", title:"Export a static site", divider:true, text:[
      "Run this command in the app folder. Fixed pages without loaders export automatically. A page that reads request headers, handles form submissions or needs fresh data on each visit requires a server."
    ], examples:[shell("npm run export")],
      after:"Check for `dist/index.html` and `dist/_bless/`. Upload only `dist/`. Keep `dist/` and `.vessel/` out of Git. For a public loader or dynamic URL, [list the pages to prerender](#prerender). The [dynamic city page](/routing#part-2) needs a server because it uses the request query and sets a header." },
    { id:"netlify", title:"Netlify", text:[
      "Open [Netlify Drop](https://app.netlify.com/drop) and drag in the [exported folder](#export). Open the assigned `.netlify.app` URL and try the theme switch.",
      "To update the same site, run `npm run export` again. Open the project’s Deploys page and drop the new `dist` folder into the [manual deploy area](https://docs.netlify.com/deploy/create-deploys/#drag-and-drop)."
    ] },
    { id:"cloudflare-pages", title:"Cloudflare Pages", text:[
      "Run these commands from `my-app` after [exporting the starter](#export). Choose a project name and production branch when Wrangler prompts you. Run the deploy command from that branch."
    ], examples:[shell("npx wrangler login\nnpx wrangler pages project create\nnpx wrangler pages deploy ./dist")],
      after:"Visit the `.pages.dev` URL. Repeat the last command after each export. If you later want Git integration, create a new Pages project. [Direct Upload](https://developers.cloudflare.com/pages/get-started/direct-upload/) projects can’t switch to Git." },
    { id:"builds", title:"Compare build support", divider:true, text:[
      "The regular server runs your app on Node.js with either HTTP engine. A static export writes files for a host to serve. A standalone build packages the app and its runtime in one executable."
    ], comparison:{
      label:"Routing support by build",
      headings:["Routing","Server","Static","Standalone"],
      rows:[
        ["[slug]","Yes","Listed paths","Yes"],
        ["[...slug]","Yes","Listed paths","No"],
        ["Redirects","Yes","At host","No"],
        ["Trailing slash rules","Yes","At host","No"],
        ["Custom error pages","Yes","HTML files","No"]
      ]
    }, after:"Vessel is in alpha. Use test data and keep the server behind the host’s HTTPS proxy. Review the [server settings](#part-3) before taking traffic." },
    { id:"mixed-pages", title:"Serve public pages alongside live routes", text:[
      "Preview feature in source builds after `0.2.0-alpha.18`. On alpha.18, prerendering applies to [static export](#prerender).",
      "In the regular server build, add `export const prerender = true` to a public page. Use a literal boolean. For `app/posts/[slug]/page.tsx`, also export `generateStaticParams()` and return a list such as `[{ slug: \"hello\" }]`. Without the opt-in, the page stays dynamic even if it ships zero JavaScript.",
      "Run `npm run build` and `npm start`. Anonymous visitors to `/posts/hello` get the generated HTML or navigation JSON. Other slugs still run `load()`. Use `npx vessel explain /posts/hello` to see both sizes. Rebuild and restart to refresh the public copy.",
      "Treat the entire loader result as public, including fields absent from the HTML. Set `VESSEL_ORIGIN` for build-time requests. Keep actions, streams, timed caches and loaders that set response headers on live pages.",
      "Only GET and HEAD requests to the exact public URL qualify. Cookies, authorization, custom identity headers, cache directives, ranges and query strings use the live path. On a built response, look for `X-Bless-Cache: prerender`. The server keeps `Cache-Control: private, no-store` on these pages.",
      "Vessel ignores transport metadata that it already hides from loaders. A proxy can add `Forwarded`, `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Host`, `X-Forwarded-Port` and `X-Forwarded-Proto` without forcing a live render. Vessel never takes the public origin from those values. Fields such as `X-Forwarded-User` and `X-Forwarded-Client-Cert` still force a live render."
    ] },
    { id:"resume", title:"Resume a public download", text:[
      "In the source preview after `0.2.0-alpha.18`, put a video in `public/clip.mp4`. Run `npm run build` and `npm start`. Both Blood and the direct Node adapter can serve a slice of the file.",
      "Run `curl -sS -H 'Range: bytes=0-1023' http://localhost:3000/clip.mp4 -o clip.part -D -`. For a file larger than 1 KiB, expect `206 Partial Content` and a 1,024-byte body. To continue, send `Range: bytes=1024-` with the original ETag in `If-Range`. If the server returns 200, replace the earlier download with the complete response.",
      "Look for `Accept-Ranges: bytes`. The regular server supports one byte range per request on public files without a precompressed copy. Your CDN or static host may handle ranges separately."
    ] },
    { id:"prerender", title:"Prerender pages and feeds", text:[
      "Use `npm run export` when the whole site can live in `dist/`. A static host has no live fallback for an unlisted path.",
      "For a fixed page with a public loader, add `export const prerender = true`. Its result appears in the HTML. For a dynamic page, export `generateStaticParams()` and return an array with one object per path.",
      "Use `{ slug: \"blue-hour\" }` for `[slug]` or `{ slug: [\"guides\", \"routing\"] }` for `[...slug]`. Each [catch-all entry](/routing#catch-all) needs a non-empty array of segments. Exported pages start any interactive controls in place and use ordinary links between documents.",
      "For a static feed, export `prerender = true` and a single GET in `app/rss.xml/route.ts`. Return a 200 response with only a Content-Type header. Set `VESSEL_ORIGIN` for build-time requests.",
      "When paths wait on independent data fetches, try `npm run export -- --concurrency 4`. The default is one path at a time. Choose a limit from 1 to 16 that fits your data source. Vessel finishes each route before starting the next.",
      "An export stops if `dist/` holds files that are new or edited since the last one. If a post-build step writes there, use `npm run export -- --force` in source builds after `0.2.0-alpha.18`. It replaces everything in `dist/`.",
      "Configure redirects and trailing slash rules on the host. If you define `app/404.tsx` or `app/error.tsx`, serve the exported `404.html` or `500.html` with its matching HTTP status."
    ] },
    { id:"part-2", title:"Choose an engine", text:[
      "Run `npm run build` to create the private server build in `.vessel/build/`. Use `npm start` to serve it. For a hosted service, push the app and `package-lock.json` to GitHub and set the service root to the folder containing `package.json`.",
      "Blood serves static files and [prerendered pages](#mixed-pages) directly. It matches requests such as `/records/blue-hour` and sends live routes to a separate Node.js process that runs loaders and renders React. The production listener can replace a crashed renderer while continuing to serve files. Use a process manager to recover from repeated crashes or a stopped listener. Vessel bundles Blood for Apple silicon Macs and glibc Linux on ARM64 and x64. Blood is experimental. Keep it on a trusted network behind a mature proxy.",
      "If the first request after a few idle seconds sometimes returns a 502 on Blood, [upgrade Vessel](/start#upgrade) and restart the server. Starting in alpha.16, Blood manages the idle timeout on its connection to the renderer. Active request deadlines stay in place.",
      "For the direct Node adapter, use `npm start -- --engine node`. Both listeners use the same build. There is no automatic switch. A running process keeps its own release when a new build succeeds. Start a new process to serve the update."
    ], examples:[shell("npm run build\nnpm start", "Local production server")] },
    { id:"part-3", title:"Server settings", text:[
      "Vessel reads the `PORT` environment variable supplied by your host. For example, `PORT=4000 npm start` listens on port 4000. The `--port` flag (or `-p`) overrides `PORT`. If the requested port is busy, startup fails. With neither option set, Vessel tries each port in order starting at 3000.",
      "Ship `.vessel/build`, the project manifest, production dependencies and any files your loader reads itself. Make `.vessel` writable for local process state. If your app writes to a SQLite file, put it on persistent storage so replacing the container preserves the data.",
      "If your app sees a local HTTP address behind an HTTPS proxy, set `VESSEL_ORIGIN` in the server environment and restart. Use the public origin, such as `https://records.example` or `https://records.example:8443`, without a path. The same setting works with Node, Blood and standalone executables.",
      "Use `new URL(request.url).origin` in a loader or route handler to read that origin. For an absolute link, use `new URL('/orders', request.url)`. Vessel removes incoming `Forwarded`, `X-Forwarded-*` and `X-Real-IP` headers. Shared loaders receive no request headers, so use the URL there too.",
      "Terminate TLS and validate the public hostname at the proxy. Forward the correct Host and strip untrusted forwarding headers."
    ] },
    { id:"rollout", title:"Deploy while people are using the app", text:[
      "Keep the previous build’s hashed assets available while old tabs are open. Start a new process, check a signed-in page, then switch traffic and drain the old process. Keep database changes compatible with both versions until you can retire the old one.",
      "Let your proxy forward `X-Vessel-Build` and `Sec-Fetch-Dest`. When a link or an enhanced form reaches a different build, Vessel can open a fresh document so the page uses one copy of React. After a successful save, that document request is a GET. Vessel does not repeat the POST.",
      "Test an upgrade and a rollback with an open tab. Save once, check the database, then try the same change again. Use a transaction with a revision check or a unique key to protect against retries by people or clients."
    ] },
    { id:"limits", title:"Set upload and response limits", text:[
      "Vessel buffers up to 1 MiB per request by default. The server allows nine seconds for the first byte. Each nonempty response chunk renews the nine-second idle timeout. A stall produces a 504 before headers or an interrupted response after headers. Pass `request.signal` to upstream requests.",
      "Set `VESSEL_MAX_BODY_BYTES`, `VESSEL_REQUEST_TIMEOUT_MS` and `VESSEL_STREAM_IDLE_TIMEOUT_MS` before starting dev or production. Blood allows smaller limits. With `--engine node`, raise the body limit to at most 64 MiB and either timeout to at most 3600000 ms. Each renderer reserves up to 64 MiB of incoming bodies in total.",
      "The command below accepts 8 MiB and waits up to 30 seconds for the first byte. Check the proxy and hosting limits too. Standalone keeps its fixed defaults and a 60-second native ceiling."
    ], examples:[shell("VESSEL_MAX_BODY_BYTES=8388608 VESSEL_REQUEST_TIMEOUT_MS=30000 npm start -- --engine node")] },
    { id:"access-log", title:"Trace a production request", text:[
      "Use `VESSEL_ACCESS_LOG=json npm start` to write a JSON line to standard output when a renderer response closes. Filter for `vessel.request` events. Match the response’s `X-Vessel-Request-Id` to the log and to `requestId` in a loader, action or API handler context. Shared loader work has no individual ID.",
      "Check `outcome` as well as `status`. A stream can start with 200 and then time out. Logs show the route pattern and timing and omit request parameters, query strings, headers, bodies and exception messages. A blocked output can drop lines. The next record reports the count in `dropped`.",
      "The default is `off`. A proxy or native listener that serves a request directly needs separate logging. The standalone executable does not emit these records."
    ] },
    { id:"shutdown", title:"Close a database pool", text:[
      "On the regular server, import `onShutdown` from `vessel-react/server`. Register `onShutdown(() => pool.end())` once where you create the pool, outside your request handler. Use the close method your driver provides. The function returned by `onShutdown` cancels registration.",
      "When you stop the server, Vessel gives active requests time to finish. It then runs cleanup callbacks together for up to two seconds. A static export also runs its callbacks after rendering or failure. A forced process kill can skip cleanup, so commit each write before reporting success to the client.",
      "In development, reuse the pool across module reloads. Shutdown callbacks run when the process stops. Editing a file does not close its pool."
    ] },
    { id:"replicas", title:"Keep live views in sync", text:[
      "A vote can reach one server while another holds a viewer’s open stream. Saving the vote to a shared database preserves it, but a local event emitter only wakes viewers on the server that received the vote.",
      "Publish changes through a shared channel or have each server check a database revision while viewers are connected. Read the latest state on reconnect. Stop listening when `request.signal` aborts and release the shared subscription when the last viewer leaves.",
      "Test by sending a write to one process and watching the other. Check that a retry has no extra effect and that reconnecting shows the most recent committed revision."
    ] },
    { id:"part-4", title:"Build one executable", text:[
      "The standalone build rejects catch-all routes, redirect rules, non-default `trailingSlash` settings, custom error pages, [multipart actions](/data#uploads), [streaming pages](/rendering#streaming) and [shutdown hooks](#shutdown). If you use any of these, run `npm run build` and `npm start` with a [regular server](#part-2).",
      "The experimental executable packages Blood, V8, routes, browser code and public assets. Use Node.js and npm to build it. The target machine needs compatible system libraries and no Node installation.",
      "Browser npm packages work as usual. Server packages must link into the executable and use supported APIs. For native Node addons or unsupported imports, run `npm run build` and `npm start`. Both regular listeners run your app in Node.js.",
      "The first standalone build downloads and verifies the runtime for the selected target. Normal installs skip these downloads. To prepare for an offline Linux build, run `npx vessel runtime --target linux-x64` while connected, then build with `--standalone --target linux-x64 --offline` after installing dependencies.",
      "Stop the server with Ctrl-C, then run these commands in `my-app`. For a different project name, use the path printed by the build. Keep secrets and writable data outside the executable.",
      "Add `--target linux-arm64` or `--target linux-x64` to the build command to target a glibc Linux host. The Apple silicon build needs macOS and `codesign`."
    ], examples:[shell("npm run build -- --standalone\n./dist/my-app --host 127.0.0.1 --port 3000")] },
    { id:"older-starters", title:"Update an older starter", text:[
      "If `vercel.json` runs `npm run export`, the project will keep publishing static files. To switch to the container, create a fresh starter with `npx create-vessel-app@latest sample --no-install`. Copy its container and ignore files beside your app’s `package.json`. Remove the old static build and output settings, keep unrelated rules and choose the Container preset.",
      "Check `scripts.export` in `package.json`. If it runs `vessel export`, you already have the current setup. If it runs `node scripts/export.mjs`, commit that file with your app. The older script supports only fixed pages without loaders.",
      "For an older starter without an export command, such as 0.2.0-alpha.2, [download the static export files](/vessel-static-export.zip). Unzip `scripts/export.mjs` and `vercel.json` beside `package.json`. Merge any existing Vercel settings. Add `\"export\": \"node scripts/export.mjs\"` inside `scripts` in `package.json` and commit the changes."
    ] }
  ]
}

export function guide(path:string) {
  const index = chapters.findIndex(c=>c.path===path)
  if (index<0 || !pages[path]) throw new Response(null,{status:404})
  const sections = pages[path].map((s,i)=>({ ...s, id:s.id ?? "part-"+(i+1) }))
  return { ...chapters[index], index, sections }
}
