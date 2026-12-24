import { useState, type ReactNode } from "react"
import { Link } from "blessjs"
import "./style.css"

export default function Layout({ children }: { children: ReactNode }) {
  const [count, update] = useState(0)
  return <>
    <link rel="icon" href="/mark.svg" />
    <header>
      <Link href="/">Home</Link>
      <Link href="/hello/Encore?note=Blue">Hello</Link>
      <button onClick={() => update(n => n + 1)}>Layout {count}</button>
    </header>
    {children}
  </>
}
