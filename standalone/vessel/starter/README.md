# Your Vessel app

Run `npm run dev` and open the URL it prints. Click **Add a star** twice. In `app/page.tsx` change `"Hello"` to `"Welcome"`. You should see the new greeting with both stars intact.

## Add a dynamic page

Save this as `app/greetings/[name]/page.tsx` and visit [/greetings/Emi](http://127.0.0.1:3000/greetings/Emi).

```tsx
import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "vesseljs"

export async function load({ params }: LoadContext<"name">) {
  return { name: params.name, visit: crypto.randomUUID() }
}

export default function Greeting({ data }: PageProps<typeof load>) {
  const [count, setCount] = useState(0)
  return (
    <main>
      <h1>Hello, {data.name}.</h1>
      <p>{data.visit}</p>
      <button onClick={() => setCount(n => n + 1)}>Stars {count}</button>
      <Link href="/">Home</Link>
    </main>
  )
}
```

`load` runs on the server. The browser receives its return value and hydrates the component. Keep secrets out of the returned data. `npm run explain -- /greetings/Emi` inspects the route from disk.

## Build and run

- `npm run build` followed by `npm start` serves the usual Node renderer. Blood handles HTTP by default. Use `npm run dev -- --engine node` and `npm start -- --engine node` for the direct Node adapter.
- `npm run build -- --standalone` packages your app, React, Blood, V8 and public assets into one file under `dist/`. The command prints the exact path. Start that executable directly. You can rename or move it.
- Use `npm run build -- --standalone --target linux-x64` or `--target linux-arm64` for the corresponding Linux distribution. The Apple silicon target needs a Mac with codesign. Available hosts depend on the installed archive.
- Pass `--port 3001` or `--workers 2` to the executable. Inspect `--help`, `--version`, `--inspect` and `--licenses` without starting the listener.

The one-file build is experimental. Use it for trusted local apps. It embeds JavaScript dependencies and includes selected Node API adapters. Packages requiring native addons, arbitrary filesystem access or dynamic module loading need the ordinary renderer. Keep writable application data outside the binary. The machine running a standalone app still needs compatible OS libraries.

Keep `vendor/vesseljs.tgz` with this project. The generated lockfile points to that local archive. Node 22.18 or later and npm are development dependencies. No registry publication is assumed.
