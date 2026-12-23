import { Link, type LoadContext, type PageProps } from "blessjs"
import { setTimeout } from "node:timers/promises"

export async function load({ request, params, headers }: LoadContext<"slug">) {
  const { slug } = params
  if (slug === "missing") throw new Response(null, { status: 404 })
  if (slug === "redirect" || (slug === "return" && request.headers.get("cookie")?.includes("redirectBack=yes")))
    throw new Response(null, { status: 302, headers: { Location: "/records/blue-hour" } })
  if (slug === "failed") throw Error("BLESS_PRIVATE_6c9a42_fixture")
  if (slug === "slow") await setTimeout(500, null, { signal: request.signal })
  if (slug === "invalid") return { slug, code: new Date() }
  headers.set("X-Page", "record")
  headers.append("Set-Cookie", "mode=first; Path=/")
  headers.append("Set-Cookie", "color=blue; Path=/")
  return { slug, code: new URL(request.url).searchParams.get("q") }
}

export default function Record({ data }: PageProps<typeof load>) {
  if (data.slug === "crash") throw Error("Intentional component failure")
  return <main>
    <title>{data.slug}</title><h1>{data.slug}</h1><p>{String(data.code)}</p>
    <Link href="/">Home</Link>
    <Link href="/records/cover.svg">Cover</Link>
    <Link href="/api/proof">API</Link>
  </main>
}
