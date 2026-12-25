import { useState } from "react"
import { Afterglow, Header, useTheme } from "../lib/afterglow"
import "./style.css"

export default function Page() {
  const greeting = "Hello"
  const [stars, setStars] = useState(0)
  const [theme, toggleTheme, ready] = useTheme()

  return (
    <main className="starter" data-theme={theme} suppressHydrationWarning>
      <link rel="icon" href="/star.svg" />
      <title>{`${greeting}, world. · Vessel`}</title>
      <Afterglow theme={theme} stars={stars} />
      <Header theme={theme} toggle={toggleTheme} ready={ready} />
      <section>
        <h1>{greeting}, <em>world.</em></h1>
        <p>Edit <code>app/page.tsx</code> and save to see your changes.</p>
        <button disabled={!ready} onClick={() => setStars(n => n + 1)}>
          Add a star <span aria-live="polite">✦ {stars}</span>
        </button>
      </section>
    </main>
  )
}
