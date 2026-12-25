import { Link, type LoadContext, type PageProps } from "vessel-react"
import { listRecords } from "../../../lib/catalog.server"

export const cache = { seconds: 60 } as const

export async function load({ params }: LoadContext<"slug">) {
  const record = (await listRecords()).find(r => r.slug === params.slug)
  if (!record) throw new Response(null, { status: 404 })
  return record
}

export default function Record({ data }: PageProps<typeof load>) {
  return (
    <main>
      <title>{data.title}</title>
      <h1>{data.title}</h1>
      <Link href="/">All records</Link>
    </main>
  )
}
