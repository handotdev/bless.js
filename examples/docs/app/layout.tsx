import { useState, useEffect, type ReactNode } from "react"
import { Mark } from "./icons"
import { Theme } from "./theme"
import "./fonts.css"
import "./landing.css"
import "./paper.css"
import "./river.css"
import "./turntable.css"

// Start decoding the embedded faces before the browser lays out the first line.
const beforePaint = `if (document.fonts) {
  Promise.allSettled([document.fonts.load("515 1em Sora"), document.fonts.load("435 1em Inter"), document.fonts.load("500 1em PlexMono")])
}
try {
  const theme = localStorage.getItem("bless-theme")
  document.documentElement.classList.toggle("light",theme === "light")
  document.documentElement.classList.toggle("night",theme !== "light")
} catch { document.documentElement.classList.add("night") }
try {
  if(location.pathname==="/" && !location.hash && performance.getEntriesByType("navigation")[0]?.type!=="back_forward" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    document.documentElement.classList.add("starting")
    setTimeout(()=>document.documentElement.classList.remove("starting"),4500)
  }
} catch {}`

export default function Layout({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(true)
  function toggle() {
    const next = !document.documentElement.classList.contains("night")
    document.documentElement.classList.toggle("light", !next)
    document.documentElement.classList.toggle("night", next)
    setDark(next)
    try {
      localStorage.setItem("bless-theme", next ? "dark" : "light")
    } catch {}
  }
  useEffect(() => {
    setDark(document.documentElement.classList.contains("night"))
    function keyboard(e: KeyboardEvent) {
      if (
        e.key === "t" &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !e.repeat &&
        !e.shiftKey &&
        !(e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable]")
      )
        toggle()
    }
    window.addEventListener("keydown", keyboard)
    return () => window.removeEventListener("keydown", keyboard)
  }, [])
  return (
    <Theme.Provider value={{ dark, toggle }}>
      <link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48" />
      <link rel="icon" type="image/svg+xml" href="/favicon.svg" sizes="any" />
      <link rel="apple-touch-icon" href="/apple-touch-icon.png" sizes="180x180" />
      <script>{beforePaint}</script>
      <div id="top">
        <a className="skip" href="#content">
          Skip to content
        </a>
        {children}
        <aside className="madeWith">
          <Mark />
          <span>
            Made with <strong>VesselJS</strong>
          </span>
        </aside>
      </div>
    </Theme.Provider>
  )
}
