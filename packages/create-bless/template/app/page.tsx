import { useState } from "react"
import "./style.css"

export default function Page() {
  const greeting = "Hello"
  const [stars, setStars] = useState(0)

  return (
    <main>
      <link rel="icon" href="/star.svg" />
      <title>{`${greeting}, world. · Bless`}</title>
      <header><img src="/star.svg" width="24" height="24" alt="" /> Bless</header>
      <section>
        <div className="print" aria-hidden="true"
          style={{ transform: `rotate(${stars * 15}deg)` }} />
        <h1>{greeting}, <em>world.</em></h1>
        <p>Edit <code>app/page.tsx</code> to make this page yours.</p>
        <button onClick={() => setStars(n => n + 1)}>
          Add a star <span aria-live="polite">✦ {stars}</span>
        </button>
      </section>
    </main>
  )
}
