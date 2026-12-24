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
