import { useState, type ReactNode } from "react"
import { Link } from "blessjs"

export default function Layout({ children }: { children: ReactNode }) {
  const [count, update] = useState(0)
  return <section aria-label="Pressing desk">
    <button onClick={() => update(n => n + 1)}>Desk {count}</button>
    <Link href="/probe/summary">Summary</Link>
    {children}
  </section>
}
