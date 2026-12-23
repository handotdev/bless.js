import type { LoadContext, PageProps } from "blessjs"
import { setTimeout } from "node:timers/promises"

let sequence = 0
export const cache = { seconds: 30 } as const

export async function load({ params, request, headers }: LoadContext<"slug">) {
  const version = ++sequence
  if (params.slug === "slow") await setTimeout(180, null, { signal: request.signal })
  if (params.slug === "private") headers.append("Set-Cookie", "visitor=" + version)
  return { version, slug: params.slug, visitor: request.headers.get("cookie") ?? request.headers.get("tenant-id") ?? "anonymous" }
}

export default function Archive({ data }: PageProps<typeof load>) {
  return <main><h1>{data.slug}</h1><output>{data.version}</output><p>{data.visitor}</p></main>
}
