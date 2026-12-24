import { useEffect, useRef, useState } from "react"
import { drawLandscape } from "./landscape"

type Theme = "dark" | "light"

export function useTheme() {
  const [theme, setTheme] = useState<Theme>("dark")
  useEffect(() => {
    try {
      if (localStorage.getItem("vessel-theme") === "light") setTheme("light")
    } catch { /* Storage is optional. */ }
  }, [])

  function toggle() {
    const next = theme === "dark" ? "light" : "dark"
    setTheme(next)
    try { localStorage.setItem("vessel-theme", next) } catch { /* Private browsing. */ }
  }
  return [theme, toggle] as const
}

export function Header({ theme, toggle }: { theme: Theme; toggle: () => void }) {
  const dark = theme === "dark"
  return (
    <header>
      <a className="brand" href="https://vesseljs.com">
        <svg aria-hidden="true" viewBox="0 0 260 240" width="21" height="20" fill="currentColor">
          <path d="M8 78C-10 37 10 5 45 5C84 5 96 52 106 88C130 179 151 194 182 180C169 214 148 236 122 236C80 236 47 162 8 78Z"/>
          <path d="M132 119C125 91 142 48 170 21C198 -6 241 2 254 30C267 59 253 83 234 110L202 154C180 183 144 168 132 119Z"/>
        </svg>
        Vessel
      </a>
      <nav>
        <a href="https://vesseljs.com/docs"><span>Documentation</span><span>Docs</span></a>
        <a href="https://github.com/handotdev/vessel.js">GitHub</a>
        <button onClick={toggle} aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}>
          <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none"
            stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            {dark ? <><circle cx="12" cy="12" r="4.25" />
              <path d="M12 1v2.5M12 20.5V23M1 12h2.5M20.5 12H23M4.2 4.2L6 6M18 18l1.8 1.8M4.2 19.8L6 18M18 6l1.8-1.8" />
            </> : <path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z" />}
          </svg>
        </button>
      </nav>
    </header>
  )
}

export function Afterglow({ theme, stars }: { theme: Theme; stars: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const element = canvas.current!
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    let frame = 0
    function resize() {
      cancelAnimationFrame(frame)
      const paint = drawLandscape(element, theme === "light")
      function tick(time: number) {
        paint(time / 1000)
        if (!motion.matches && !document.hidden) frame = requestAnimationFrame(tick)
      }
      tick(motion.matches ? 0 : performance.now())
    }
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    motion.addEventListener("change", resize)
    document.addEventListener("visibilitychange", resize)
    return () => {
      observer.disconnect()
      motion.removeEventListener("change", resize)
      document.removeEventListener("visibilitychange", resize)
      cancelAnimationFrame(frame)
    }
  }, [theme])

  return (
    <div className="afterglow" aria-hidden="true">
      <canvas ref={canvas} />
      {Array.from({ length: Math.min(64, stars) }, (_, i) => {
        const n = Math.max(0, stars - 64) + i
        const x = (n * 37 + 31) % 97
        const y = (n * 53 + 49) % 97
        return <i key={n} style={{
          left: (n % 2 ? 76 + x * .2 : 23 - x * .2) + "%",
          ["--offset" as string]: y * .39 + "%",
          fontSize: 13 + n % 5 * 3,
        }}>✦</i>
      })}
    </div>
  )
}
