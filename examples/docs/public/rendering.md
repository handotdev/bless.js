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

function Vote() {
  const [count, setCount] = useState(0)
  return <button onClick={() => setCount(count + 1)}>Votes {count}</button>
}

export default function Article() {
  return <article><h1>Field notes</h1><aside><Vote /></aside></article>
}
```

Keep the control as the only child of a stable element such as `aside`. Pass simple values from a loader or literal props. Independent controls can’t share React context.

## Share state across the page

When controls must coordinate, lift their state into the page or a shared layout. Use hooks and event handlers directly, as the starter does at `/`.

An interactive layout, a shared provider or an import the compiler cannot verify can keep the whole page hydrated. A layout that only displays markup and renders `children` once can still qualify for HTML.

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
