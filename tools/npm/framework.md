# Vessel

Vessel is a React framework built with Blood. Use one file-based router and write server loaders alongside interactive TypeScript components.

## Start a project

Use Node.js 22.18+ and npm 10+.

```sh
npx create-vessel-app@latest my-app
cd my-app
npm run dev
```

The dev server opens your app once it is listening. Use `npm run dev -- --no-open` to skip the browser or `npm run dev -- --port 0` to use a free port. Run `npx vessel --help` inside the app to see the available commands. For plain terminal output set `NO_COLOR=1`.

## Add a page

Save this as `app/hello/[name]/page.tsx`, then visit `/hello/Emi`.

```tsx
import { Link, type LoadContext, type PageProps } from "vessel-react"

export function load({ params }: LoadContext<"name">) {
  return { name: params.name }
}

export default function Page({ data }: PageProps<typeof load>) {
  return <main><h1>Hello, {data.name}</h1><Link href="/">Home</Link></main>
}
```

The browser receives the return value of `load`. Keep credentials and private fields on the server.

Use `npm run build` and `npm start` for a production build. Blood handles HTTP on Apple silicon and glibc Linux on ARM64 and x64. The standard server uses Node for React. Use `--engine node` with `vessel dev` or `vessel start` for direct Node serving.

This is an alpha. Standalone builds (`npm run build -- --standalone`) embed V8 and support a subset of Node APIs. Evaluate with trusted apps before deploying. See [Vessel](https://vesseljs.com) for more.
