import { setTimeout } from "node:timers/promises"
import { Link, type LoadContext } from "blessjs"

export async function load({ request }: LoadContext) {
  if (process.env.BLESS_TEST !== "1") throw new Response(null, { status: 404 })
  await setTimeout(900, undefined, { signal: request.signal })
  return null
}

export default function Slow() {
  return (
    <main className="frame blank">
      <title>Slow pressing · Runout</title>
      <h1>Slow pressing</h1>
      <Link href="/">Back to the shop</Link>
    </main>
  )
}
