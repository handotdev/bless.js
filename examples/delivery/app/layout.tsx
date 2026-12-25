import type { ReactNode } from "react"
import "./style.css"

function Cover() {
  return (
    <div className="cover" aria-hidden="true">
      <div className="vinyl"><span /></div>
      <div className="sleeve">
        <div className="imprint"><b>SA</b><span>33⅓ RPM</span></div>
        <div className="waves" />
        <div className="edition"><strong>Side A</strong><span>STEREO<br />No. 001</span></div>
      </div>
    </div>
  )
}

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="frame">
      <header>
        <a className="brand" href="/"><i aria-hidden="true" />Side A</a>
        <nav aria-label="Library">
          <a href="/">Shelf</a>
          <a href="/tempo">Tap tempo</a>
          <a href="/search">Search</a>
        </nav>
      </header>
      <div className="spread">
        <div className="page">{children}</div>
        <Cover />
      </div>
      <footer>
        <p className="native"><b>HTML only</b> Save and remove records with JavaScript off.</p>
        <p className="isolated"><b>One React control</b> Only the tempo meter hydrates.</p>
        <p className="interactive"><b>Full React page</b> Search as you type, or submit a regular form.</p>
        <span>Built with Vessel</span>
      </footer>
    </div>
  )
}
