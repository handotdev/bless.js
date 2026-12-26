import type { LoadContext, PageProps } from "vessel-react"
import "./app.css"

export function load({ request }: LoadContext) {
  const saved = /(?:^|;\s*)blue_hour=1(?:;|$)/.test(request.headers.get("cookie") || "")
  return { saved }
}

export default function Record({ data }: PageProps<typeof load>) {
  return (
    <main className="store">
      <title>Runout Records</title>
      <figure><img src="/blue-hour.svg" alt="Blue Hour by Emi Sato Trio" /></figure>
      <div>
        <h1>Blue Hour</h1>
        <form method="post" action="/pick">
          <button name="intent" value={data.saved ? "remove" : "save"} className={data.saved ? "saved" : ""}>
            {data.saved ? "Saved" : "Save"}
          </button>
        </form>
      </div>
    </main>
  )
}
