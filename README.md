<p align="center">
  <a href="https://vesseljs.com/"><img src="docs/vessel-logo.svg" alt="Vessel" width="190"></a>
</p>

<p align="center">
  <strong>The fastest React framework</strong><br>
  in our <a href="#performance">100-page catalog benchmark</a>
</p>

<p align="center">
  <a href="https://vesseljs.com/start">Docs</a> ·
  <a href="https://vesseljs.com/example">Demo</a> ·
  <a href="https://vesseljs.com/benchmarks">Benchmarks</a> ·
  <a href="https://vesseljs.com/changelog">Changelog</a>
</p>

Write a database query and a React hook in the same TypeScript file. Vessel runs the query on the server and gives your component typed data. Use [plain HTML forms](https://vesseljs.com/data#forms) or [hydrate a single control](docs/delivery.md).

## Create an app

Vessel is in **alpha**. Use Node.js 22.18+ and npm 10+. [Check deployment limits](https://vesseljs.com/deployment#builds)

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

If the browser doesn’t open, follow the URL printed in your terminal. Click **Add a star** twice. In `app/page.tsx`, change `"Hello"` to `"Welcome"` and save. The greeting changes and you keep both stars.

[Setup](https://vesseljs.com/start#installation) · [Upgrade](https://vesseljs.com/start#upgrade) · [Migrate a React app](https://vesseljs.com/migration)

<details>
<summary>Start with a coding agent</summary>

Paste this prompt into your agent.

```text
Start a Vessel app using
https://vesseljs.com/start.md
```

For an existing project, use the [migration instructions](https://vesseljs.com/migration.md) to move one route at a time. The [documentation index](https://vesseljs.com/llms.txt) lists the guides your agent can read.

</details>

## Your first route

Create `app/shows/[city]/page.tsx`. The `[city]` folder turns the last part of the URL into `params.city`.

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

`PageProps<typeof load>` infers the type of `data`. The same pattern works with a [SQLite query](START-HERE.md#change-a-query-without-losing-your-search).

Every field you return from `load` can reach the browser. Keep credentials in server-only modules (`*.server.ts`).

## Inspect and build

In a second terminal, inspect the last request without replaying it.

```sh
npm run explain -- /shows/Oslo
```

The [request trace](https://vesseljs.com/debugging) shows the route file, render time and JavaScript sent to the browser. For JSON, use `npm run --silent explain -- /shows/Oslo --json`.

Stop the dev server, then check types, build and start the production server.

```sh
npm run check
npm run build
npm start
```

For full-stack apps, use the [regular build](tools/npm/RELEASE-READINESS.md#what-to-ship). Blood handles HTTP by default on supported platforms and Node.js runs your application code. The [experimental standalone build](https://vesseljs.com/deployment#part-4) supports a narrower set of server packages and features.

**In the source preview after alpha.18**, add `export const prerender = true` to a public page to serve its HTML and navigation data from Blood. Keep personalized pages live in the same app. [Try a mixed build](examples/docs/public/deployment.md#serve-public-pages-alongside-live-routes) · [Run Side A locally](examples/delivery/README.md) · [See what changed in the benchmarks](native/experiments/phase1/reads/README.md)

[Full walkthrough](START-HERE.md) · [Routing](https://vesseljs.com/routing) · [Deployment](https://vesseljs.com/deployment)

## Performance

In our 100-page catalog, **Vessel alpha.15** served fresh HTML in **1.11 ms** at p50. Next.js App Router 16.5.3 took **19.99 ms** on the same workload.

Each request looked up a record in memory and rendered a new page. We ran 32 concurrent clients in a Linux ARM64 VM on an Apple M4 Pro and took the median of 12 rounds. Vessel used Blood for HTTP and Node.js for rendering.

[See the alpha.15 chart](https://github.com/handotdev/vessel/blob/d63293a6598c28c7c9102f0cb9875818e8c32e0d/BENCHMARKS.md#fresh-html-response-time) · [Verify offline](BENCHMARKS.md#verify-the-published-numbers)

<details>
<summary>npm download sizes through alpha.18</summary>

The `vessel-react` SDK shrank by **74,938 bytes** between alpha.15 and alpha.18. Each size below links to the compressed npm archive for the SDK or the `create-vessel-app` starter.

| Release | SDK | Starter |
| --- | ---: | ---: |
| 0.2.0-alpha.18 | [837,453](https://registry.npmjs.org/vessel-react/-/vessel-react-0.2.0-alpha.18.tgz) | [80,292](https://registry.npmjs.org/create-vessel-app/-/create-vessel-app-0.2.0-alpha.18.tgz) |
| 0.2.0-alpha.17 | [882,674](https://registry.npmjs.org/vessel-react/-/vessel-react-0.2.0-alpha.17.tgz) | [80,089](https://registry.npmjs.org/create-vessel-app/-/create-vessel-app-0.2.0-alpha.17.tgz) |
| 0.2.0-alpha.16 | [912,554](https://registry.npmjs.org/vessel-react/-/vessel-react-0.2.0-alpha.16.tgz) | [80,085](https://registry.npmjs.org/create-vessel-app/-/create-vessel-app-0.2.0-alpha.16.tgz) |
| 0.2.0-alpha.15 | [912,391](https://registry.npmjs.org/vessel-react/-/vessel-react-0.2.0-alpha.15.tgz) | [80,085](https://registry.npmjs.org/create-vessel-app/-/create-vessel-app-0.2.0-alpha.15.tgz) |

Sizes are in bytes before installing dependencies. We verified each file against npm’s SHA-512 integrity value. [Compare package sizes](https://vesseljs.com/benchmarks#package-versions).

</details>

## Contributing

See the [contributor guide](CONTRIBUTING.md) for setup and tests. To try the examples without downloading the benchmark archives, use the [small checkout](START-HERE.md#small-checkout).

[Report a bug](https://github.com/handotdev/vessel/issues/new?template=bug.yml) · [Suggest a feature](https://github.com/handotdev/vessel/issues/new?template=feature.yml) · [Get help](https://github.com/handotdev/vessel/discussions)

Please [report suspected vulnerabilities privately](SECURITY.md).

## License

[MIT](LICENSE)
