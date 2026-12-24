// app/hello/[name]/page.tsx
import { useState } from "react"
import type { LoadContext, PageProps } from "blessjs"

export async function load({ params, request }: LoadContext<"name">) {
  const note = new URL(request.url).searchParams.get("note") ?? ""
  return { name: params.name, note, id: crypto.randomUUID() }
}

export default function Hello({ data }: PageProps<typeof load>) {
  const [count, setCount] = useState(0)
  return (
    <main>
      <h1>Hello, {data.name}</h1>
      <p>{data.note}</p>
      <output>{data.id}</output>
      <button onClick={() => setCount(n => n + 1)}>Stars {count}</button>
    </main>
  )
}
