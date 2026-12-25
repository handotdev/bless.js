# Your Vessel app

Run `npm run dev`. Vessel prints the local URL and opens it in your browser when the server is ready. Click **Add a star** twice. In `app/page.tsx`, change `"Hello"` to `"Welcome"` and save. The greeting should change with both stars still visible.

## Publish a static site

Push the app to GitHub, including `vercel.json`, `scripts/export.mjs` and the lockfile. Import the repository in Vercel. Set **Root Directory** to the folder containing this `package.json` (for example, `my-app` if you committed the entire folder). Leave the build and output overrides off. Vercel runs `npm run export` and publishes `dist/` on each deployment.

Run `npm run export` locally to inspect `dist/index.html` or upload `dist/` to a static host. Keep `dist/` and `.vessel/` out of Git. The files in `public/` are assets such as icons.

Static exports support fixed pages without loaders. Dynamic routes like the example below, server loaders and API handlers require a [Vessel server](https://vesseljs.com/deployment#render).

## Add your first dynamic route

Save this as `app/hello/[name]/page.tsx` and open `/hello/Emi`.

```tsx
import { Link, type LoadContext, type PageProps } from "vessel-react"

export function load({ params }: LoadContext<"name">) {
  return { name: params.name }
}

export default function Page({ data }: PageProps<typeof load>) {
  return <main><h1>Hello, {data.name}</h1><Link href="/">Home</Link></main>
}
```

`load` runs on the server. The browser receives the return value, so leave out secrets. Put private imports in `*.server.ts` and use them only from loaders or API handlers.

## Commands

| Goal | Command |
| --- | --- |
| Develop without opening the browser | `npm run dev -- --no-open` |
| Develop on another port | `npm run dev -- --port 3001` |
| Check TypeScript | `npm run check` |
| Inspect a route | `npm run explain -- /hello/Emi` |
| Export static pages to `dist/` | `npm run export` |
| Build in `.vessel/build/` and serve | `npm run build && npm start` |
| Create an experimental executable | `npm run build -- --standalone` |

Commit the lockfile. On another machine, run `npm ci` using Node.js 22.18+ and npm 10+. Blood is bundled for Apple silicon and glibc Linux on ARM64 and x64. To use the direct Node renderer run `npm run dev -- --engine node` or `npm start -- --engine node`.

The standalone executable embeds V8 and supports a subset of Node APIs. Use the ordinary build for apps that depend on native Node addons.
