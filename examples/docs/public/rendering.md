# Browser JavaScript

See which parts of a page need JavaScript and check what a visitor downloads.

[Interactive guide](https://vesseljs.com/rendering) · [All guides](https://vesseljs.com/llms.txt)

## What runs in the browser?

On a direct visit, Vessel sends HTML rendered on the server. At build time it decides how much of the page needs React in the browser. Starting React on existing HTML is called hydration.

| Page | Mode | Hydration |
| --- | --- | --- |
| Plain article | html | None |
| Article with a vote button | islands | The button |
| Shared page state | full | The whole page |

Try these examples in a [new app](https://vesseljs.com/start). Check a production build because development includes JavaScript for live edits.

## Start with HTML

Create `app/plain/page.tsx`. This page only needs a heading and a link. On a direct production visit to `/plain`, the HTML contains both, with no script tag.

### app/plain/page.tsx

```tsx
export default function Page() {
  return <main><h1>Hello</h1><a href="/about">About</a></main>
}
```

An HTML-only page can still run a loader on every request. The [preference form](https://vesseljs.com/data#forms) can even save a cookie. A [static export](https://vesseljs.com/deployment#export) is different because it has no server to run actions.

## Make one control interactive

Create `app/about/page.tsx`. Only the vote button needs state. Vessel starts React for this control and leaves the rest of the article as HTML.

### app/about/page.tsx

```tsx
import { useState } from "react"
import { useHydrated } from "vessel-react"

function Vote() {
  const ready = useHydrated()
  const [count, setCount] = useState(0)
  return <button disabled={!ready} onClick={() => setCount(count + 1)}>Votes {count}</button>
}

export default function Article() {
  return <article><h1>Field notes</h1><aside><Vote /></aside></article>
}
```

Keep the control as the only child of a stable element such as `aside`. Pass simple values from a loader or literal props. Independent controls can’t share React context.

## Share state across the page

When controls must coordinate, lift their state into the page or a shared layout. Use hooks and event handlers directly, as the starter does at `/`.

For a control that needs React, call `const ready = useHydrated()` and set `disabled={!ready}`. The hook returns false in the initial HTML and true once the component can handle input. Leave native links and server action forms usable immediately.

An interactive layout, a shared provider or an import the compiler cannot verify can keep the whole page hydrated. A layout that only displays markup and renders `children` once can still qualify for HTML.

## Stream a slower section

On the regular server, set `export const stream = true` on a page. In `load()`, await access checks and anything that determines the status or headers. Return a slower read as a top-level promise and pass `request.signal` to the read.

Open `/reading` directly. React shows the heading and fallback while the book is loading. The delay stands in for a database call. Each resolved value must be JSON data you can send to the browser.

### app/reading/page.tsx

```tsx
import { Suspense, use } from "react"
import { setTimeout as wait } from "node:timers/promises"
import type { LoadContext, PageProps } from "vessel-react"

export const stream = true

export function load({ request }: LoadContext) {
  const book = wait(600, "Moonrise", { signal: request.signal })
  return { title: "Reading list", book }
}

function Pick({ book }: { book: Promise<string> }) {
  return <p>{use(book)}</p>
}

export default function Page({ data }: PageProps<typeof load>) {
  return <main>
    <h1>{data.title}</h1>
    <Suspense fallback={<p>Finding a book…</p>}>
      <Pick book={data.book} />
    </Suspense>
  </main>
}
```

Link navigation waits for the completed data. Direct visits stream HTML and use JavaScript to reveal each section. The full page hydrates when the document finishes. For a strict script policy, use the `nonce` supplied to an uncached document loader. Deferred reads require a page without shared loader caching. Static export and standalone builds reject streamed pages.

## Check the production output

Run these commands from the app directory. Expect `HTML only` for `/plain`, `Vote` under Hydrate for `/about` and `full` for the unmodified starter at `/`.

```sh
npm run build
npm run explain -- /plain
npm run explain -- /about
npm run --silent explain -- / --json
```

Run `npm start`. Open each URL in a new tab, disable the network cache, reload and filter requests by JS. Following a Vessel `Link` can reuse an existing React tree and fetch code that a direct visit skips.

## Set a JavaScript budget

After adding [the preferences page](https://vesseljs.com/data#forms), merge this rule into `vessel.config.json`. It allows 100,000 initial JavaScript bytes per route and requires zero for `/preferences`. Use a single number for one site-wide limit. For dynamic pages, use the exact route pattern, such as `/records/[slug]`.

Vessel counts each initial external script response body once with gzip accepted. HTML, inline data, CSS, later imports and navigation requests are separate. Inspect `build.browser` in the JSON report for `mode`, `reason`, `widgets` and `wireBytesWithGzip`.

### vessel.config.json

```json
{
  "maxInitialJsBytes": { "*": 100000, "/preferences": 0 }
}
```

Put `"use client"` at the top of the preferences page to force full hydration. Run `npm run build`. The error identifies the route that exceeded the budget. Remove the directive and rebuild. [Compare the measured sizes](https://vesseljs.com/benchmarks#delivery).

[Next guide · Caching](https://vesseljs.com/cache.md)
