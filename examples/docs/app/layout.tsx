import { useState, useEffect, type ReactNode, createContext } from "react"
import { Mark } from "./icons"
import "./landing.css"
import "./paper.css"

// Match the saved theme before the browser paints the server-rendered page.
const themeScript = `try {
  const theme = new URLSearchParams(location.search).get("theme") ?? localStorage.getItem("bless-theme")
  document.documentElement.classList.toggle("night",theme !== "light")
} catch { document.documentElement.classList.add("night") }`

export const Theme = createContext({ dark: true, toggle: () => {} })

export default function Layout({ children }: { children: ReactNode }) {
  const [dark, setDark] = useState(true)
  function toggle() {
    const next = !document.documentElement.classList.contains("night")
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
      <script>{themeScript}</script>
      <div id="top">
        <a className="skip" href="#content">
          Skip to content
        </a>
        {children}
        <aside className="madeWith">
          <Mark />
          <span>
            Made with <strong>Bless</strong>
          </span>
        </aside>
      </div>
    </Theme.Provider>
  )
}
