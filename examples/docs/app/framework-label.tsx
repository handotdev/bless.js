import type { ReactNode } from "react"
import { Mark } from "./icons"

// Local SVGs from tanstack.com/brand-guide, reactrouter.com/brand and vercel.com/geist/brands.
export function FrameworkLabel({ id, children }: { id: string; children: ReactNode }) {
  const brand = id === "default" || id === "node" ? "vessel"
    : id === "router-node" ? "router" : id === "pages" ? "next" : id
  return (
    <span className="frameworkLabel">
      <span className="frameworkLogo" data-brand={brand} aria-hidden="true">
        {brand === "vessel" && <Mark />}
      </span>
      <span>{children}</span>
    </span>
  )
}
