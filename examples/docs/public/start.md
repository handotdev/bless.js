# Start a Vessel app

Use this guide to set up a new Vessel app or work in an existing one. For a specific task, choose a chapter from the [guide index](https://vesseljs.com/llms.txt).

## Choose the project

Read the repository instructions first. Check `node --version` and `npm --version`. The CLI requires Node.js 22.18+ and npm 10+. For a new environment, use Node.js 22.24 or newer.

- For a new app, use the requested directory or a new `my-app` directory. Create in `.` only when the current folder is empty and intended for the project.
- If `package.json` already lists `vessel-react`, work in that app. Read its local instructions and scripts, skip scaffolding and use `npm ci` if the locked dependencies are missing.
- For an upgrade, run `npx vessel --version`, review the [changelog](https://vesseljs.com/changelog) and follow the [upgrade instructions](https://vesseljs.com/start#upgrade). Keep the package and lockfile changes together. Otherwise preserve the installed version.
- If the user wants to move an existing app to Vessel, use the [migration guide](https://vesseljs.com/migration.md). Preserve the original project.

## Create a new app

Run these commands only for a new project.

```sh
npx --yes create-vessel-app@latest my-app
cd my-app
```

The installer creates a TypeScript project and installs dependencies. If installation fails after creating the files, run `npm ci` inside that folder. See [installation options](https://vesseljs.com/start#installation).

## Run and verify

```sh
npm run dev -- --no-open --port 0
```

Keep this process running. Use the exact URL printed in the terminal. Port 0 selects a free port. On a platform without a compatible Blood binary, use `npm run dev -- --engine node --no-open --port 0`.

Request the printed URL and verify HTTP 200 and the expected page content. The unchanged starter shows “Hello, world.” and an “Add a star” button. If a browser is available, click it and verify the count changes. For a setup-only request, return the working local URL and stop here.

## Add a page when requested

Edit `app/page.tsx` for the homepage. Each directory under `app/` adds a route segment. A page default-exports a React component. Vessel supplies the document. Use React hooks directly. For shared UI, use a `layout.tsx` that accepts `children`.

For example, `app/hello/[name]/page.tsx` renders “Hello, Emi” at `/hello/Emi`. Add it only if relevant to the task.

```tsx
import { Link, type LoadContext, type PageProps } from "vessel-react"

export function load({ params }: LoadContext<"name">) {
  return { name: params.name }
}

export default function Page({ data }: PageProps<typeof load>) {
  return <main><h1>Hello, {data.name}</h1><Link href="/">Home</Link></main>
}
```

`load` runs on the server. Its return value reaches the browser. Keep secrets and private dependencies in `*.server.ts` and return only public fields. Use `route.ts` for HTTP handlers. See [routing](https://vesseljs.com/routing.md) and [data and forms](https://vesseljs.com/data.md).

## Handle a form submission

For [reads and writes at the same URL](https://vesseljs.com/data#load-and-action), export `load` and `action` from the same page. In `app/todos/page.tsx`, `GET /todos` calls `load()` to list todos and `POST /todos` calls `action()` to add one. A `<form method="post">` submits to the current URL by default.

A page action accepts same-origin, URL-encoded POST requests by default. On the regular server, use a [multipart action](https://vesseljs.com/data#uploads) for small files. A [custom click handler](https://vesseljs.com/data#without-form) can use `fetch()` with a `URLSearchParams` body and handle the response itself. Authenticate the caller, authorize the write and validate every input. Check the [server form example](https://vesseljs.com/data#forms) for typed errors, redirects and limits. An action needs a server. Use a separate `route.ts` for JSON and webhooks.

## Verify your changes

1. Visit the changed route and exercise the requested interaction. If a [new page returns 404](https://vesseljs.com/debugging#new-route), check the path, wait for the terminal update and retry. Restart the dev server only if the route still fails.
2. To inspect that request as JSON, run `npm run --silent explain -- "/hello/Emi" --json` with the actual path and query. Check `build.route` and `observed.status`.
3. Run `npm run check` and `npm run build` from the project root.
4. Inspect [production browser JavaScript](https://vesseljs.com/rendering.md) with `npm run --silent explain -- / --json` for the actual route. Check `build.browser.mode` and `build.browser.wireBytesWithGzip`. Open the production URL directly to verify transfer sizes. Development includes refresh scripts.
5. Report the working URL, changes, checks and any failures. Follow the [debugging guide](https://vesseljs.com/debugging.md) if needed. For a deployment request, [choose the build](https://vesseljs.com/deployment.md) that supports the app’s routes.
