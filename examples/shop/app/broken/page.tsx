import { Link, type LoadContext } from "blessjs"

export async function load({ request }: LoadContext) {
  if (process.env.BLESS_TEST !== "1") throw new Response(null, { status: 404 })
  if (new URL(request.url).searchParams.get("retry") !== "1") throw Error("Deliberate shop loader failure")
  return null
}

export default function Recovered() {
  return (
    <main className="frame blank">
      <title>Back on the air · Runout</title>
      <h1>Back on the air</h1>
      <Link href="/">Back to the shop</Link>
    </main>
  )
}
