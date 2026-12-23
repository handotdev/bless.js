import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link } from "blessjs"
import { Icon, Star } from "./icons"
import "./style.css"

const repo = "https://github.com/handotdev/bless.js"

function Wordmark() {
  return <Link className="logo" href="/" aria-label="Bless home"><Star size={36}/>Bless</Link>
}

export default function Layout({children}: {children: ReactNode}) {
  const [dark, setDark] = useState(false)
  const [open, setOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  function toggleTheme(on: boolean) {
    document.documentElement.dataset.theme = on ? "night" : "day"
    setDark(on)
    try { localStorage.setItem("bless-theme", on ? "night" : "day") } catch {}
  }
  useEffect(() => {
    try { if (localStorage.getItem("bless-theme") === "night") toggleTheme(true) } catch {}
    const close = () => setOpen(false)
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && menuButton.current?.ariaExpanded === "true") {
        setOpen(false)
        menuButton.current.focus()
      }
    }
    window.addEventListener("keydown", escape)
    window.addEventListener("popstate", close)
    return () => {
      window.removeEventListener("keydown", escape)
      window.removeEventListener("popstate", close)
    }
  }, [])
  return <>
    <link rel="icon" href="/star.svg" type="image/svg+xml"/>
    <a href="#main" className="skip">Skip to content</a>
    <header className="mast" id="top">
      <div className="container top" onClick={e => { if ((e.target as Element).closest("a")) setOpen(false) }}>
        <Wordmark/>
        <nav id="navigation" aria-label="Main" data-open={open}>
          <Link href="/docs">Documentation</Link>
          <Link href="/#benchmarks">Benchmarks</Link>
          <Link href="/#example">Example</Link>
        </nav>
        <div className="utilities">
          <a className="git" href={repo} target="_blank" rel="noreferrer" aria-label="Bless on GitHub">
            <Icon name="github" size={19}/><span>GitHub</span><Icon name="out" size={14}/>
          </a>
          <button type="button" className="icon-button theme" aria-label={dark ? "Use light theme" : "Use dark theme"}
            onClick={() => toggleTheme(!dark)}><Icon name={dark ? "sun" : "moon"} size={19}/></button>
          <button type="button" className="icon-button menu" ref={menuButton}
            aria-expanded={open} aria-controls="navigation" aria-label={open ? "Close navigation" : "Open navigation"}
            onClick={() => setOpen(!open)}><Icon name={open ? "close" : "menu"} size={23}/></button>
        </div>
      </div>
    </header>
    <main id="main" onClick={() => {if (open) setOpen(false)}}>{children}</main>
    <footer className="foot">
      <div className="container bottom"><Wordmark/><span>This site runs on Bless.</span>
        <Link href="/docs">Documentation</Link>
        <a href={repo} target="_blank" rel="noreferrer">GitHub <Icon name="out" size={14}/></a>
        <a href="#top" className="up">Back to top <Icon name="arrow" size={16}/></a>
      </div>
    </footer>
  </>
}
