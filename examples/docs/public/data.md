# Data & forms

Read data, save changes and control what reaches the browser.

[Interactive guide](https://vesseljs.com/data) · [All guides](https://vesseljs.com/llms.txt)

## One URL, two server functions

Export `load()` and `action()` from `app/todos/page.tsx`. Both handle requests to `/todos`. The HTTP method tells Vessel which function to call first.

| Request | Function | Purpose |
| --- | --- | --- |
| GET /todos | load() | List todos |
| POST /todos | action() | Add a todo |

A `<form method="post">` submits to the current URL by default. You don’t need an `onClick` handler or a separate API route. After a successful save on the same page, Vessel runs `load()` again to show the updated list. [See the form example](https://vesseljs.com/data#forms).

## Read data with load()

Create this page and visit `/hello/Emi`. Vessel runs `load()` on the server and passes its result to the component as `data`. Return only fields this visitor may see.

### app/hello/[name]/page.tsx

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

You should see “Hello, Emi”. Click Add a star. React updates the count in the browser. `PageProps<typeof load>` gives `data` the return type of your loader.

## Save a change with action()

Save the file below as `app/preferences/page.tsx`. Open `/preferences`, click Use list and reload. The page remembers your choice because `action()` writes a cookie and `load()` reads it.

The clicked button sends its `name` and `value` as `view=list`. Read them from `formData`. Check permissions and validate the submitted values before you write.

### app/preferences/page.tsx

```tsx
import type { ActionContext, LoadContext, PageProps } from "vessel-react"

export function load({ request }: LoadContext) {
  const cookies = request.headers.get("cookie") ?? ""
  return { view: /(?:^|;\s*)view=list(?:;|$)/.test(cookies) ? "list" : "grid" }
}

export function action({ formData, headers, request }: ActionContext) {
  const values = formData.getAll("view")
  const view = values[0]
  if (values.length !== 1 || (view !== "list" && view !== "grid")) {
    return { error: "Choose grid or list." }
  }
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : ""
  headers.append("Set-Cookie", `view=${view}; HttpOnly; Path=/; SameSite=Lax${secure}`)
}

export default function Page({ data, actionData }: PageProps<typeof load, typeof action>) {
  return (
    <main>
      <h1>Current view: {data.view}</h1>
      <form method="post">
        <button name="view" value="grid">Use grid</button>
        <button name="view" value="list">Use list</button>
        {actionData && <p role="alert">{actionData.error}</p>}
      </form>
    </main>
  )
}
```

This form works with JavaScript disabled. It needs a server to handle the POST, so it can’t be [exported as static files](https://vesseljs.com/deployment#export). If you need a custom click handler, [submit with fetch](https://vesseljs.com/data#without-form).

## Show validation errors

Return an object with a nonempty `error` string, such as `{ error: "Choose grid or list." }`. Vessel runs the loader again and returns status 422. The page receives the current `data` and the message in `actionData.error`.

On success, return nothing to stay on the same page or return a same-origin redirect. A native form receives a 303 redirect. A fully hydrated page can refresh the data in place when there are no response headers or redirects.

Use `pending` to disable the submit button while a hydrated page is saving. If there’s no loader, type the component props as `PageProps<undefined, typeof action>`.

## Read from a server module

Try this in a fresh starter. Create `lib/catalog.server.ts`, then replace the starter’s `app/page.tsx`. The catalog stands in for a database. Keep database drivers and credentials in server modules.

### lib/catalog.server.ts

```ts
export async function listRecords() {
  return [
    { slug: "blue-hour", title: "Blue Hour" },
    { slug: "after-rain", title: "After Rain" }
  ]
}
```

### app/page.tsx

```tsx
// app/page.tsx
import { useState } from "react"
import { Link, type PageProps } from "vessel-react"
import { listRecords } from "../lib/catalog.server"

export async function load() {
  return { records: await listRecords() }
}

export default function Page({ data }: PageProps<typeof load>) {
  const [query, setQuery] = useState("")
  const matches = data.records.filter(record =>
    record.title.toLowerCase().includes(query.toLowerCase())
  )

  return (
    <main>
      <h1>Records</h1>
      <input aria-label="Search records" value={query}
        onChange={event => setQuery(event.target.value)} />
      <ul>
        {matches.map(record => (
          <li key={record.slug}>
            <Link href={`/records/${record.slug}`}>{record.title}</Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
```

Open `/` and type Blue. Only Blue Hour should remain. [Add the record detail page](https://vesseljs.com/cache#part-1) to make the links work.

## Check what reaches the browser

View the source of the catalog page. The records are already in the HTML. React reuses that data when it takes over in the browser, so the initial loader runs once. Filtering hides records the browser already received.

Keep private fields out of `data` and `actionData`, even if the page never displays them. Vessel removes the loader and its exclusive imports from the browser build. Shared helpers and top-level code may still run in the browser.

Try the [record picker](https://vesseljs.com/example) or [download the example](https://vesseljs.com/record-picker.zip). Extract the ZIP into your app and visit `/example` with the dev server running.

## Return JSON values

Use strings, finite numbers, booleans, null, arrays and plain objects. Convert dates to strings and large integers to decimal text. Vessel rejects cycles, undefined, non-finite numbers, negative zero, getters and class instances.

Give every array index a value and omit extra properties. Use `null` for an empty slot or filter out missing rows. For the exact field path, such as `data.records[2].price`, [enable debug output](https://vesseljs.com/debugging#details).

## Set status and headers

For a missing record, throw `new Response(null, { status: 404 })` from `load()`. To redirect, throw a Response with status 303 and a Location header. Set response headers on the loader context. Append each Set-Cookie separately.

Read cookies and authorization from `request` in a private loader. Use `request.signal` to cancel work after a disconnect or deadline. Page responses use `private, no-store`. [API handlers](https://vesseljs.com/routing#part-4) can set their own policy.

## Submit without a form

A form is the simplest way to send a POST. You can also call `fetch()` from an `onClick` handler. To try it, open the [preferences page](https://vesseljs.com/data#forms), choose Use grid and run this in the browser console.

### Browser console

```js
fetch("/preferences", {
  method: "POST",
  body: new URLSearchParams({ view: "list" })
})
```

Reload to see “Current view: list”. By default, `fetch()` follows the redirect and receives the new HTML. It leaves the current page in place. In your handler, check the response status, display any errors and refresh the view on success. For a JSON response, [use a route handler](https://vesseljs.com/routing#part-4).

## Form format and limits

By default, an action receives a URL-encoded POST and `formData` is a `URLSearchParams` object. Use `getAll` to detect duplicate values. Authenticate the caller and authorize each change. Make retries safe, for example with a unique database constraint.

Actions accept up to 4,096 fields and a [body limit](https://vesseljs.com/deployment#limits) of 1 MiB by default. Vessel checks Origin or, if absent, a matching Referer. Set [VESSEL_ORIGIN](https://vesseljs.com/deployment#part-3) behind a proxy. For JSON or webhooks, use a [route handler](https://vesseljs.com/routing#part-4).

## Upload a file

On the regular server, add `export const multipart = true` to a page and use `MultipartActionContext`. Set the form encoding to `multipart/form-data`. Both multipart and URL-encoded submissions now give the action a `FormData` object.

Save this page and visit `/upload`. Choose a small text file and click Count words. The action returns a count without storing the file. Try submitting with no file, then correct the error. This works with JavaScript disabled too.

### app/upload/page.tsx

```tsx
import type { LoadContext, MultipartActionContext, PageProps } from "vessel-react"

export const multipart = true

export function load({ request }: LoadContext) {
  return { words: new URL(request.url).searchParams.get("words") }
}

export async function action({ formData, headers }: MultipartActionContext) {
  const file = formData.get("note")
  if (!(file instanceof File) || !file.size || file.size > 65536)
    return { error: "Choose a nonempty text file up to 64 KiB." }
  const words = (await file.text()).match(/\S+/gu)?.length ?? 0
  headers.set("location", "?words=" + words)
}

export default function Page({ data, actionData, pending }: PageProps<typeof load, typeof action>) {
  return <main>
    <form method="post" encType="multipart/form-data">
      <label>Note <input type="file" name="note" accept="text/plain" /></label>
      <button disabled={pending}>{pending ? "Reading" : "Count words"}</button>
      {actionData && <p role="alert">{actionData.error}</p>}
    </form>
    {data.words !== null && <p>Words: {data.words}</p>}
  </main>
}
```

Use `getAll()` for multiple files. Enhanced forms warn before sending files that reach the [body limit](https://vesseljs.com/deployment#limits). Leave room for other fields and multipart boundaries. Check permissions, size and contents before saving. Treat filenames and MIME types as user input. Keep private files outside `public/`. For large files, upload directly to object storage.

## Environment variables

Read private variables inside `load()`, `action()` or a route handler. Keep shared server utilities in `*.server.ts` and pass only the result the visitor needs.

For build mode, read `import.meta.env.DEV` or `import.meta.env.PROD` as booleans. Both `import.meta.env.MODE` and `process.env.NODE_ENV` give you `development` or `production`. Read each field directly so Vessel can replace the expression at compile time.

## Try a SQLite query

In an unmodified starter, save this file as `app/crate/page.tsx`. It uses the starter stylesheet and Node’s built-in SQLite. Each request creates three records in memory. Node 22 may print an experimental warning.

Open `/crate`, type `i` and change `DESC` to `ASC` in the SQL. After Rain should move ahead of Melt Index while the search stays put. Follow Back to the starter, then go Back in the browser. The search returns from the URL.

### app/crate/page.tsx

```tsx
import { DatabaseSync } from "node:sqlite"
import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "vessel-react"
import "../style.css"

export function load({ request }: LoadContext) {
  const db = new DatabaseSync(":memory:")
  try {
    db.exec(`CREATE TABLE records (title TEXT, year INTEGER);
      INSERT INTO records VALUES ('Blue Hour', 1977), ('After Rain', 1972), ('Melt Index', 1994);`)
    const rows = db.prepare("SELECT title, year FROM records ORDER BY year DESC").all()
    return {
      search: new URL(request.url).searchParams.get("q") ?? "",
      records: rows.map(r => ({ title: String(r.title), year: Number(r.year) }))
    }
  } finally {
    db.close()
  }
}

export default function Crate({ data }: PageProps<typeof load>) {
  const [query, setQuery] = useState(data.search)
  const matches = data.records.filter(r => r.title.toLowerCase().includes(query.toLowerCase()))

  function search(q: string) {
    setQuery(q)
    history.replaceState(history.state, "", q ? "?q=" + encodeURIComponent(q) : location.pathname)
  }

  return (
    <main>
      <title>My crate · Vessel</title>
      <header><img src="/star.svg" alt="" width="24" /> Vessel</header>
      <section>
        <h1>My <em>crate.</em></h1>
        <p><input type="search" aria-label="Search records" placeholder="Search records"
          style={{ font: "inherit", maxWidth: "100%", border: "1px solid #81796c", borderRadius: 32, padding: "8px 20px" }}
          value={query} onChange={e => search(e.target.value)} /></p>
        <div aria-live="polite">
          {matches.map(r => <div key={r.title}><code>{r.year}</code> {r.title}</div>)}
          {!matches.length && "No records found"}
        </div>
        <p><Link href="/" style={{ color: "#a62319" }}>Back to the starter</Link></p>
      </section>
    </main>
  )
}
```

View source at `/crate?q=i`. Only two titles appear on screen, but the page data also contains Blue Hour. Check the browser’s JavaScript responses for `node:sqlite` and `SELECT title`. Both stay on the server.

[Next guide · Browser JavaScript](https://vesseljs.com/rendering.md)
