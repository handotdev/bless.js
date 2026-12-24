# Your first Vessel app

Run `npm run dev`, open [localhost](http://127.0.0.1:3000) and add two stars. Change `greeting` from `"Hello"` to `"Welcome"` in `app/page.tsx`. The heading and tab title change together. A compatible edit keeps both stars.

| Goal | Command |
| --- | --- |
| Check types | `npm run check` |
| Build with strict checks | `npm run build` |
| Serve that build | `npm start` |
| Inspect the last local visit | `npm run explain -- /` |
| Use the direct Node control | `npm run dev -- --engine node` |

Keep `vendor/blessjs.tgz` with the lockfile. This local alpha uses Node 22.18+ and includes experimental Blood 0.0.19 listeners for macOS arm64 and Linux arm64 with glibc. It never selects another engine automatically.

## One-file deployment

With the standalone distribution, run `npm run build -- --standalone`. The command prints the executable name and its target. Copy that file to a compatible machine and run it with `--host 127.0.0.1 --port 3000`. Use `--target linux-arm64` or `--target linux-x64` after `--standalone` to choose a Linux release host. Linux builds use glibc and zlib. The Mac build requires Apple silicon and local signing on macOS.

The embedded engine runs React and bundled JavaScript. Node and npm are still used for development and builds. Most Node built-ins and native addons are unsupported in standalone. Keep secrets in runtime environment variables and keep writable data outside your executable. Use `npm run build` and `npm start` when a dependency needs Node.

## A second page

Save this as `app/greetings/[name]/page.tsx` and visit `/greetings/Emi`.

```tsx
import { Link, type LoadContext, type PageProps } from "blessjs"

export async function load({ params }: LoadContext<"name">) {
  return { greeting: "Welcome, " + params.name }
}

export default function Page({ data }: PageProps<typeof load>) {
  return <main><h1>{data.greeting}</h1><Link href="/">Home</Link></main>
}
```

The loader runs on the server. Its return value is public JSON, shared with the browser. Keep private imports in `*.server.ts` and use them only from loaders or API handlers. Use `app/api/records/route.ts` for HTTP method exports. A common `app/layout.tsx` receives `children`.
