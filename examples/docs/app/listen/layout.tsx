import { Page, Search } from "../site"
import type { ReactNode } from "react"
import { Link } from "blessjs"

export default function Layout({children}:{children:ReactNode}) {
  return <Page><div className="guideBar"><Link href="/start">Guide</Link><Search/></div><main className="wrap standalone">
    <title>Record selector · VesselJS</title>
    <h1>A working page</h1>
    {children}
    <Link className="underline" href="/">See the source</Link>
  </main></Page>
}
