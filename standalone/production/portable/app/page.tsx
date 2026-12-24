import { useState } from 'react'
import type { PageProps } from 'vesseljs'
import { catalog } from '../lib/catalog.server'

export async function load() {
  return catalog()
}

export default function Page({ data }: PageProps<typeof load>) {
  const [plays, setPlays] = useState(0)
  return <main>
    <h1>{data.name}</h1>
    <p>{data.slug} · {data.format} · {data.bytes} bytes</p>
    <button onClick={() => setPlays(n => n + 1)}>Plays {plays}</button>
  </main>
}
