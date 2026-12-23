import type { ReactNode } from "react"
import { Link } from "blessjs"

export default function Layout({children}:{children:ReactNode}) {
  return <main className="wrap standalone">
    <title>Record selector · Bless</title>
    <h1>A working page</h1>
    {children}
    <Link className="underline" href="/">See the source</Link>
  </main>
}
