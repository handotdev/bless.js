<p align="center">
  <a href="https://vesseljs.com/"><img src="docs/vessel-logo.svg" alt="Vessel" width="190"></a>
</p>

<p align="center"><strong>The fastest React framework</strong></p>

<p align="center">
  <a href="https://vesseljs.com/start">Docs</a> ·
  <a href="https://vesseljs.com/changelog">Changelog</a> ·
  <a href="https://vesseljs.com/llms.txt">For agents</a> ·
  <a href="https://vesseljs.com/example">Demo</a> ·
  <a href="https://vesseljs.com/benchmarks">Benchmarks</a>
</p>

Write a database query and a React hook in the same TypeScript file. Vessel runs the query on the server and gives your component typed data.

- **Ship less JavaScript.** Use [plain HTML forms](https://vesseljs.com/data#forms) or [hydrate just one control](docs/delivery.md).
- **Keep state across edits.** [Change a SQL query](START-HERE.md#change-a-query-without-losing-your-search) without losing your search.
- **Trace a request.** Check [bundle size, cache hits and render time](https://vesseljs.com/debugging) in the CLI.

## Create an app

Use Node.js 22.18+ and npm 10+. [Setup options](https://vesseljs.com/start#installation)

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

The dev server opens your app in a local browser. If it doesn’t open, follow the printed URL. Edit `app/page.tsx` to see your changes.

Already using Vessel? [Upgrade your existing app](https://vesseljs.com/start#upgrade) and keep its source and configuration.

**Using a coding agent?** Paste this prompt.

```text
Start a Vessel app using
https://vesseljs.com/start.md
```

Moving an existing React app? The [migration guide](https://vesseljs.com/migration) and [agent instructions](https://vesseljs.com/migration.md) cover one route at a time.

## Your first route

Create `app/shows/[city]/page.tsx`. The `[city]` folder makes the city name a URL parameter.

```tsx
import { useState } from "react"
import type { LoadContext, PageProps } from "vessel-react"

export function load({ params }: LoadContext<"city">) {
  return { city: params.city, price: 20 }
}

export default function Show({ data }: PageProps<typeof load>) {
  const [tickets, setTickets] = useState(1)

  return (
    <main>
      <h1>Live in {data.city}</h1>
      <p>Total: ${data.price * tickets}</p>
      <button onClick={() => setTickets(tickets + 1)}>
        Add ticket
      </button>
    </main>
  )
}
```

Open `/shows/Oslo`. The server runs `load` and renders **Live in Oslo** with a total of `$20`. Click **Add ticket** and React updates the total to `$40` without another request.

`PageProps<typeof load>` infers the type of `data`. Keep secrets in server-only modules (`*.server.ts`). Every field you return from `load` can reach the browser.

## Inspect and build

Run `npm run explain -- /shows/Oslo` in a second terminal to inspect the last visit without replaying it. For JSON, use `npm run --silent explain -- /shows/Oslo --json`.

Stop the dev server, then check types, build and start the production server.

```sh
npm run check
npm run build
npm start
```

[Full walkthrough](START-HERE.md) · [Routing](https://vesseljs.com/routing) · [Deployment](https://vesseljs.com/deployment)

## Contributing

[Local setup](START-HERE.md#starting-from-a-fresh-checkout) · [Architecture](ARCHITECTURE.md) · [Report a bug](https://github.com/handotdev/vessel.js/issues/new) · [Discussions](https://github.com/handotdev/vessel.js/discussions)

## License

[MIT](LICENSE)
