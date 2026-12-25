# [![Vessel - Full-stack React. Built for speed.](docs/vessel.png)](https://vesseljs.com/)

**Vessel is a full-stack React framework.** Write a database query and a React hook in the same file. The query stays on the server. Vessel can hydrate a single interactive control on an otherwise static page.

[Documentation](https://vesseljs.com/start) · [Live example](https://vesseljs.com/example) · [Migration](https://vesseljs.com/migration) · [Benchmarks](https://vesseljs.com/benchmarks) · [Discussions](https://github.com/handotdev/vessel.js/discussions)

## Create an app

The [installer](https://www.npmjs.com/package/create-vessel-app) sets up React, TypeScript and the [Vessel alpha](https://www.npmjs.com/package/vessel-react). You need **Node.js 22.18+** and **npm 10+**.

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

Open the URL printed in your terminal. Click **Add a star** twice, then change `"Hello"` to `"Welcome"` in `app/page.tsx` and save. The greeting updates and both stars stay.

<picture>
  <source media="(max-width: 540px)" srcset="docs/starter-mobile.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/starter.png">
  <img src="docs/first-edit.png" alt="Editing the greeting in app/page.tsx changes Hello to Welcome while the star count stays at two.">
</picture>

**Using a coding agent?** Start a new app with the prompt below. For an existing app, use the [migration prompt](https://vesseljs.com/migration#agent).

```text
Start a Vessel app using
https://vesseljs.com/start.md
```

<details>
<summary>Installation options, supported platforms and ports</summary>

- Use `.` instead of `my-app` in an empty folder. Add `--no-install` to write just the project files. Run `npm ci` inside the app to install later or resume an interrupted install.
- By default, a native server written in Blood handles HTTP and Node.js renders React. The npm package ships native binaries for Apple silicon and glibc Linux on ARM64 and x64. On other platforms, try `npm run dev -- --engine node`.
- Vessel tries port 3000, then the next free port. Use `npm run dev -- --port 4000` for a fixed port or `npm run dev -- --no-open --port 0` for a free port without opening a browser.

[More installation options](https://vesseljs.com/start#installation) · [Troubleshooting](https://vesseljs.com/debugging)

</details>

## Load data and use React in one file

Create `app/hello/[name]/page.tsx`. The brackets make `name` a URL parameter.

```tsx
import { useState } from "react"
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
}
```

Open `/hello/Emi` on your dev server. The server runs `load` and returns HTML containing **Hello, Emi**. Click **Add a star**. React updates the count in the browser without another request.

`PageProps<typeof load>` infers the type of `data`. The browser receives every field you return, including fields you never display. Read credentials in server-only modules (`*.server.ts`) and return just the data the page needs.

[Try a SQLite query](START-HERE.md#change-a-query-without-losing-your-search) · [Add an API](START-HERE.md#add-an-api) · [Explore routing](https://vesseljs.com/routing)

### Inspect a request

After visiting `/hello/Emi`, run this in a second terminal inside `my-app`.

```sh
npm run explain -- /hello/Emi
```

**BUILD** shows which file matched and how much JavaScript it ships. **LAST REQUEST** shows the status, cache decision, and time spent loading data and rendering. Vessel reads the local trace without replaying the request. For JSON, use `npm run --silent explain -- /hello/Emi --json`.

## Build and deploy

Stop the dev server with Ctrl+C. From the app directory, check types, build and start the production server.

```sh
npm run check
npm run build
npm start
```

- **Server rendering** supports per-request data, cookies and writes. Use `npm start -- --engine node` for the direct Node.js server.
- **Static hosting** uses `npm run export` to write `dist/`. For the dynamic route above, [list the paths to prerender](START-HERE.md#prerender-a-static-site) first.
- **Vercel** can build the experimental standalone server using the generated `Dockerfile.vercel`. See [deployment options and limits](https://vesseljs.com/deployment).

## How much JavaScript ships?

The compiler decides how much of each page to hydrate. Open each route directly in the [Side A production demo](START-HERE.md#try-server-forms-without-browser-javascript) to see all three modes.

- [Shelf](examples/shelf/app/page.tsx) uses native forms to save records with JavaScript disabled.
- [Tap tempo](examples/delivery/app/tempo/page.tsx) hydrates just the meter. The artwork and navigation stay HTML.
- [Search](examples/delivery/app/search/page.tsx) hydrates the full page for live filtering.

[See a server `action` beside `load`](https://vesseljs.com/data#forms) · [Set a JavaScript budget](docs/delivery.md#enforce-a-budget) · [Compare script sizes](tools/npm/benchmarks/DELIVERY.md)

## How fast is it?

In our [100-page catalog benchmark](https://vesseljs.com/benchmarks), standalone Vessel `0.2.0-alpha.1` had a median response time of **0.69 ms** for freshly rendered HTML. We measured time to the last byte with 32 concurrent clients on loopback in a Linux ARM64 VM on an Apple M4 Pro.

<a href="https://vesseljs.com/benchmarks">
  <picture>
    <source media="(max-width: 540px)" srcset="docs/response-time-mobile.svg">
    <img src="docs/response-time.svg" alt="Median response time across 12 rounds. Lower is faster. Vessel 0.69 ms, TanStack Start 2.53 ms, React Router 9.18 ms and Next.js App Router 15.27 ms.">
  </picture>
</a>

We tested the experimental standalone build with one embedded V8 worker. The default `npm start` server renders React with Node.js. [Explore all 12 rounds, browser startup and edit times](https://vesseljs.com/benchmarks) or [download the measurements](examples/docs/public/benchmarks.json).

## Contributing

[Set up the repository](START-HERE.md#starting-from-a-fresh-checkout) and run `npm test`. To try the [record shop](examples/shop/) or [docs site](examples/docs/) without downloading the benchmark archive, use the [small checkout](START-HERE.md#small-checkout). Both apps run on Vessel.

[Architecture](ARCHITECTURE.md) · [Verification](VERIFICATION.md) · [Report a bug](https://github.com/handotdev/vessel.js/issues/new) · [Ask a question](https://github.com/handotdev/vessel.js/discussions)

## License

[MIT](LICENSE). Bundled third-party components retain their own licenses and notices.
