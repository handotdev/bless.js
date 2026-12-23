# Bless first-use review

**Verdict — the two packages and README were enough to build and run a new app.** I installed the packed generator, built a walking-trail planner, and exercised it in Chrome on development Blood, production Blood and production Node. The first-run issues I found were a missing icon and two documentation gaps. None blocked the app.

I used a fresh directory on Darwin arm64 with Node 22.18.0 and npm 10.9.3. I used the supplied npm cache in offline mode, so this does not test a cold registry install. I read the supplied README, the generated starter files I needed to edit and CLI help. I did not read implementation files, repository examples, tests or other guides. The only parent dependency I used was Playwright for browser automation in a temporary Chrome profile. All app traffic was on loopback.

## What got in the way

1. **The JSON command needed one extra flag.** Redirecting `npm run explain -- '/walks/harbor/glass-beach?pace=slow' --json` included npm's script banner. JSON.parse failed at `>`. Show `npm run --silent explain -- '/walks/harbor/glass-beach?pace=slow' --json` in the README. That produced one parseable object with `build` and `observed`. Include the query in the example. After visiting a URL with `?pace=slow`, the bare path correctly showed build information but no matching trace.
2. **The first page produced a console error.** Two clean Chrome runs reported `GET /favicon.ico` returning 404 on the starter. A direct request confirmed the 404. This repeated in production on both engines. Include `public/favicon.ico` or declare the existing star SVG as the icon. After isolating this one error I saw no React hydration warnings or other browser errors.
3. **The tutorial ends the first step in production.** A reader following the steps straight through will add the next page while `npm start` is running. Move the build/start step after the page and API exercises or tell readers to stop production and return to dev. I found the port and host flags through `npm run dev -- --help`. One example with `npm run dev -- --port 3100` would also teach npm's flag separator.

The first local socket bind returned EPERM inside the review sandbox. Running the same command with local socket permission worked. This was an environment restriction.

## Checks and observations

| Exercise | Result |
| --- | --- |
| Packed generator | Installed one generator package and 36 application dependencies. The generated vendor tarball matched the separately supplied runtime byte for byte. |
| Starter live edit | Clicked Add a star twice, changed “Hello, world.” to “Hello, tide pool.” on disk, and saw the new heading with ✦ 2 still in the button. |
| New files during dev | The development server discovered a nested layout, a two-parameter page, a shared server module and an API without a restart. Both starter and edited app passed type checking. |
| First response | `/walks/harbor/glass-beach?pace=slow` returned 200, `X-Walk: glass-beach` and HTML containing Glass Beach and 3 km · 60 min. The unrelated Owl Loop record was absent. A missing trail returned 404. |
| Browser behavior | A click changed Plan walk to Planned. Following Old Jetty changed the title and content to 2 km · 30 min. The field notes persisted. Back restored the original 60-minute result and notes. Home loaded the starter and its counter worked. |
| API | GET filtered three walks to two in the harbor. HEAD returned 200 and an empty body. POST calculated 9 km for three laps and rejected a negative count with 400. This fixture used valid JSON requests and made no persistent changes. |
| Production | Built three routes. The HTTP and browser checks passed under both engines. The production trace for the queried path showed a 200 data response after Back. A subsequent offline clean install, type check and rebuild also passed. |

## Reproduction

I worked in `.work/fresh-review` beneath the checkout. Run the following there with the original artifacts. The scripts and new source files are reproduced below. The paths to Playwright in the two browser scripts refer only to the test runner in the checkout. Use a second terminal in the same review directory for client checks and share the exported npm settings. I stopped each server with Ctrl-C before running the next one.

```sh
export npm_config_offline=true npm_config_cache=/Users/han/Desktop/bless/.work/npm
unset NODE_PATH
cp ../../README.md ../checkpoints/alpha/*.tgz .
mkdir generator
npm install --prefix generator --ignore-scripts --no-audit --no-fund ./create-bless-0.1.0-alpha.1.tgz
./generator/node_modules/.bin/create-bless my-app
cd my-app
npm ls --all
npm run dev -- --help
npm run dev -- --host 127.0.0.1 --port 42831
```

In the second terminal I verified the starter, then added the files below while dev stayed live.

```sh
node stars.cjs
curl -si http://127.0.0.1:42831/favicon.ico | head -c 380
cd my-app
npm run check
mkdir -p lib 'app/walks/[park]/[trail]' app/api/walks
# Save the four walk files below.
npm run check
npm run explain -- /walks/harbor/glass-beach
cd ..
node check.cjs 42831
cd my-app
npm run explain -- /walks/harbor/glass-beach
npm run explain -- /api/walks
npm run explain -- '/walks/harbor/glass-beach?pace=slow' --json > ../explain-banner.json
npm run --silent explain -- '/walks/harbor/glass-beach?pace=slow' --json > ../explain-raw.json
node -e 'const fs=require("node:fs");for(const p of ["../explain-banner.json","../explain-raw.json"]){try{console.log(p,JSON.parse(fs.readFileSync(p,"utf8")).observed.engine)}catch(e){console.log(p,e.message)}}'
cmp ../blessjs-0.1.0-alpha.1.tgz vendor/blessjs.tgz
```

From `my-app`, after stopping dev, I ran the following. The commented client commands ran from the review directory in the second terminal.

```sh
npm run build && npm start -- --host 127.0.0.1 --port 42832
# node check.cjs 42832
# cd my-app && npm run explain -- '/walks/harbor/glass-beach?pace=slow'
# Stop Blood.
./node_modules/.bin/tsc --noEmit --listFilesOnly | grep -v "$(pwd)/" | head -n 15
NODE_DEBUG=module,esm ./node_modules/.bin/bless build 2> ../module-audit.log
grep -Ec '(load |Storing |Translating ).*/Users/han/Desktop/bless/node_modules/' ../module-audit.log || true
npm start -- --engine node --host 127.0.0.1 --port 42833
# node check.cjs 42833
# Stop Node.
npm ci --offline --no-audit --no-fund
npm run check
npm run build
```

The TypeScript file list contained no paths outside the generated app. The build log search reported zero parent package loads. After shutdown, `lsof -nP -iTCP:42831 -iTCP:42832 -iTCP:42833 -sTCP:LISTEN` showed no listeners.

<details>
<summary>Reviewed input SHA-256 values</summary>

```text
da6a1f60a6b1e320d35416b034eeb50557b2fcd847180c27355a1be45d5deaf7  README.md
5a748949237c2af5ba6fa13b7fc97713af4c71f964f99068767b05ca8ed843e8  blessjs-0.1.0-alpha.1.tgz
ddd7b4982e7d2b86e78301c7d325c0d672432647d15271bdf7d0edd465cad33d  create-bless-0.1.0-alpha.1.tgz
```

</details>

<details>
<summary>Independent route, API and browser checks</summary>

The initial browser check used a strict empty-console assertion that surfaced the favicon 404. I restored the starter greeting between runs. The final scripts below log the known missing icon separately.

**`my-app/lib/walks.server.ts`**

```ts
export const walks = [
  { park: "harbor", trail: "glass-beach", name: "Glass Beach", km: 3 },
  { park: "harbor", trail: "old-jetty", name: "Old Jetty", km: 2 },
  { park: "grove", trail: "owl-loop", name: "Owl Loop", km: 4 }
]
```

**`my-app/app/walks/layout.tsx`**

```tsx
import { useState, type ReactNode } from "react"

export default function Walks({ children }: { children: ReactNode }) {
  const [notes, setNotes] = useState("")
  return (
    <section>
      <label>Field notes <input value={notes} onChange={event => setNotes(event.target.value)} /></label>
      {children}
    </section>
  )
}
```

**`my-app/app/walks/[park]/[trail]/page.tsx`**

```tsx
import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "blessjs"
import { walks } from "../../../../lib/walks.server"

export async function load({ params, request, headers }: LoadContext<"park" | "trail">) {
  const walk = walks.find(w => w.park === params.park && w.trail === params.trail)
  if (!walk) throw new Response(null, { status: 404 })
  const slow = new URL(request.url).searchParams.get("pace") === "slow"
  const next = walks.find(w => w.park === params.park && w.trail !== params.trail)
  headers.set("X-Walk", walk.trail)
  return { walk, minutes: walk.km * (slow ? 20 : 15), next: next ?? null }
}

export default function Walk({ data }: PageProps<typeof load>) {
  const [planned, setPlanned] = useState(false)
  return (
    <main>
      <title>{data.walk.name}</title>
      <h1>{data.walk.name}</h1>
      <p>{data.walk.km} km · {data.minutes} min</p>
      <button onClick={() => setPlanned(!planned)}>{planned ? "Planned" : "Plan walk"}</button>
      {data.next && <Link href={`/walks/${data.next.park}/${data.next.trail}`}>{data.next.name}</Link>}
      <Link href="/">Home</Link>
    </main>
  )
}
```

**`my-app/app/api/walks/route.ts`**

```ts
import { walks } from "../../../lib/walks.server"

export function GET(request: Request) {
  const park = new URL(request.url).searchParams.get("park")
  return Response.json(walks.filter(walk => !park || walk.park === park))
}

export async function POST(request: Request) {
  const { trail, laps } = await request.json()
  const walk = walks.find(w => w.trail === trail)
  if (!walk || !Number.isSafeInteger(laps) || laps <= 0 || laps > 10)
    return Response.json({ error: "Choose a walk and 1 to 10 laps." }, { status: 400 })
  return Response.json({ km: walk.km * laps })
}
```

**`stars.cjs`**

```js
const {chromium} = require('../../node_modules/playwright')
const fs = require("node:fs/promises")
const assert = require("node:assert/strict")
;(async () => {
 const browser = await chromium.launch({channel:"chrome",headless:true})
 try {
 const page = await browser.newPage()
 page.setDefaultTimeout(8000)
 const errors = []
 page.on("console", msg => { if (["error","warning"].includes(msg.type())) errors.push([msg.text(), msg.location().url]) })
 page.on("pageerror", err => errors.push(err.message))
 await page.goto("http://127.0.0.1:42831/")
 const stars = page.getByRole("button", { name: /Add a star/ })
 await stars.click()
 await stars.click()
 await page.getByText("✦ 2").waitFor()
 console.log("after two clicks", await stars.textContent())
 const file = "my-app/app/page.tsx"
 const source = await fs.readFile(file, "utf8")
 const changed = source.replace("Hello, <em>world.", "Hello, <em>tide pool.")
 assert.notEqual(source, changed)
 await fs.writeFile(file,changed)
 await page.getByRole("heading", { name:"Hello, tide pool." }).waitFor()
 console.log("after edit", await stars.textContent())
 assert.match(await stars.textContent(), /✦ 2/)
 console.log(errors); assert.deepEqual(errors.filter(([,url]) => !url.endsWith("/favicon.ico")),[])
 } finally { await browser.close() }
})().catch(e=>{console.error(e);process.exitCode=1})
```

**`check.cjs`**

```js
const { chromium } = require('../../node_modules/playwright')
const assert = require('node:assert/strict')
const port = Number(process.argv[2])
assert([42831, 42832, 42833].includes(port))
const base = 'http://127.0.0.1:' + port
const walk = '/walks/harbor/glass-beach?pace=slow'
;(async () => {
  let response = await fetch(base + walk)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('x-walk'), 'glass-beach')
  const html = await response.text()
  assert.match(html, /<h1>Glass Beach<\/h1>/)
  assert.match(html.replaceAll('<!-- -->', ''), /3 km · 60 min/)
  assert(!html.includes("Owl Loop"))
  console.log('SSR, query string, title, filtered data and custom header OK',response.headers.get('x-bless-engine'))
  response = await fetch(base + '/walks/harbor/absent')
  assert.equal(response.status,404)
  response = await fetch(base + '/api/walks?park=harbor')
  assert.equal(response.status,200)
  assert.deepEqual((await response.json()).map(walk=>walk.name),['Glass Beach','Old Jetty'])
  response = await fetch(base + '/api/walks?park=grove',{method:'HEAD'})
  assert.equal(response.status,200)
  assert.equal(await response.text(),'')
  for (const laps of [3,-1]) {
    response = await fetch(base + '/api/walks', { method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify({trail:'glass-beach',laps}) })
    assert.equal(response.status,laps===3?200:400)
    if (laps===3) assert.deepEqual(await response.json(),{km:9})
  }
  console.log('loader 404, API GET, HEAD, and POST validation OK')
  const browser = await chromium.launch({channel:'chrome',headless:true})
  try {
    const page = await browser.newPage()
    page.setDefaultTimeout(8000)
    const errors=[]
    page.on('console',msg=>{
      if (['warning','error'].includes(msg.type())) {
        if (msg.location().url===base+'/favicon.ico') return console.log('favicon:',msg.text())
        errors.push([msg.text(),msg.location().url])
      }
    })
    page.on('pageerror',err=>errors.push(err.message))
    await page.goto(base + walk)
    const button = name => page.getByRole('button',{name})
    const heading = name => page.getByRole('heading',{name})
    const notes = page.getByRole('textbox',{name:'Field notes'})
    await heading('Glass Beach').waitFor()
    assert.equal(await page.title(),'Glass Beach')
    await button('Plan walk').click()
    await button('Planned').waitFor()
    await notes.fill("Pack water")
    await page.getByRole('link',{name:'Old Jetty'}).click()
    await heading('Old Jetty').waitFor()
    assert.equal(await page.title(),'Old Jetty')
    assert.equal(await notes.inputValue(),"Pack water")
    await page.getByText('2 km · 30 min').waitFor()
    console.log('hydration, Link, title, new loader data and layout continuity OK. On second page:',await page.getByRole('button').textContent())
    await page.goBack()
    await heading('Glass Beach').waitFor()
    await page.getByText('3 km · 60 min').waitFor()
    assert.equal(await notes.inputValue(),"Pack water")
    await page.getByRole('link',{name:'Home'}).click()
    await heading('Hello, tide pool.').waitFor()
    await button(/Add a star/).click()
    await page.getByText("✦ 1").waitFor()
    console.log('browser Back, Home and star OK',errors)
    assert.deepEqual(errors,[])
  } finally { await browser.close() }
})().catch(e=>{ console.error(e); process.exitCode=1 })
```

</details>
