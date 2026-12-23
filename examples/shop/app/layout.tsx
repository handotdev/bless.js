import type { ReactNode } from "react"
import { Link } from "blessjs"
import { Icon, Mark } from "./icons"
import { ShelfProvider, useShelf } from "./picks"
import "./shop.css"

function Header() {
  const { picks } = useShelf()
  return (
    <header className="mast" id="top">
      <div className="frame mast-row">
        <a className="skip" href="#content">Skip to content</a>
        <Link className="brand" href="/" aria-label="Runout Records home">
          <Mark />Runout
        </Link>
        <span className="tagline">Independent record shop</span>
        <Link href="/saved" className="saved-link">
          <Icon name="heart" fill={!!picks?.length} />
          Saved picks
          <span className="counter" aria-label={picks ? `${picks.length} records` : "Loading"}>{picks?.length ?? "–"}</span>
        </Link>
      </div>
    </header>
  )
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <ShelfProvider>
      <link rel="icon" type="image/svg+xml" href="/runout.svg" />
      <Header />
      <noscript><p className="frame">You can browse and search here. Enable JavaScript to edit saved picks.</p></noscript>
      <div id="content" tabIndex={-1}>{children}</div>
      <footer className="frame shop-footer">
        <Link href="/"><Mark />Runout Records</Link>
        <a href="#top">Back to top <Icon name="top" /></a>
      </footer>
    </ShelfProvider>
  )
}
