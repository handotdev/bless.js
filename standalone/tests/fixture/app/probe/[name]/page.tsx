import { useState } from "react"
import { Link, type LoadContext, type PageProps } from "blessjs"
import { load as readGreeting } from "../../hello/[name]/page"
import { observe } from "../../../lib/oracle.server"
import styles from "./probe.module.css"

export async function load(context: LoadContext<"name">) {
  const greeting = await readGreeting(context)
  const { format } = await import("../../../lib/format.server")
  const ticket = await observe(greeting.name, context.request.signal)
  const color = context.request.headers.get("x-color") ?? "blue"
  const visitor = context.request.headers.get("cookie") ?? null
  context.headers.set("X-Pressing", ticket)
  return { ...greeting, ticket, color, visitor, formatted: format(greeting.note) }
}

export default function Receipt({ data }: PageProps<typeof load>) {
  const [seconds, setSeconds] = useState(0)
  async function calculate() {
    const { default: milliseconds } = await import("ms")
    setSeconds(milliseconds("90s") / 1000)
  }
  return <main className={styles.panel}>
    <title>{data.name + " · Receipt"}</title>
    <h1>{data.name}</h1>
    <output>{data.ticket}</output>
    <pre>{data.formatted}</pre>
    <button onClick={calculate}>Seconds {seconds}</button>
    <Link href="/failure/loader">Broken route</Link>
  </main>
}
