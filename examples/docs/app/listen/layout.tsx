import { Page } from "../site"
import { Metadata } from "../metadata"
import { selectorTitle } from "../../lib/contents"
import type { ReactNode } from "react"
import { Link } from "vessel-react"

export default function Layout({children}:{children:ReactNode}) {
  return <Page><main className="wrap standalone">
    <Metadata path="/listen" title={selectorTitle}
      description="Browse four records in a small Vessel app. React updates the selection without reloading the page."/>
    <h1>A working page</h1>
    {children}
    <Link className="underline" href="/">See the source</Link>
  </main></Page>
}
