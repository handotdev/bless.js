import type { ReactNode } from "react"

export default function ExampleLayout({ children }: {children: ReactNode}) {
  return <>
    <title>Record picker — Bless</title>
    <h1 className="picker-heading">Record picker</h1>
    {children}
  </>
}
