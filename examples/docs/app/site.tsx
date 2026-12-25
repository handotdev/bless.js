import { useContext, useRef, useEffect, useState, type ReactNode } from "react"
import { Link } from "vessel-react"
import { Mark, Sun, Moon, Menu } from "./icons"
import { CopyAction } from "./copy-action"
import { Artwork } from "./artwork"
import { Theme } from "./theme"
import { benchmarkPage, changelog, command } from "../lib/contents"

export const github = "https://github.com/handotdev/vessel.js"
export const siteName = "Vessel"

export function Site({ children }: { children: ReactNode }) {
  return (
    <>
      {children}
      <aside className="madeWith">
        <Mark />
        <span>
          Made with <strong>{siteName}</strong>
        </span>
      </aside>
    </>
  )
}

function Brand() {
  return (
    <Link className="brand" href="/" aria-label={siteName + " home"}>
      <Mark />
      {siteName}
    </Link>
  )
}

type NavigationProps = { current?: "documentation" | "benchmarks" | "changelog" }

function Links({ current }: NavigationProps) {
  return (
    <>
      <Link href="/start" aria-current={current === "documentation" ? "page" : undefined}>
        Documentation
      </Link>
      <Link href={benchmarkPage.path} aria-current={current === "benchmarks" ? "page" : undefined}>
        {benchmarkPage.title}
      </Link>
      <Link href={changelog.path} aria-current={current === "changelog" ? "page" : undefined}>
        {changelog.title}
      </Link>
      <a href={github} target="_blank" rel="noreferrer">
        GitHub
      </a>
    </>
  )
}
export function Header({ current }: NavigationProps) {
  const { dark, toggle } = useContext(Theme)
  const [open, setOpen] = useState(false)
  const menu = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const stop = new AbortController()
    const options = { signal: stop.signal }
    function close() {
      setOpen(false)
    }
    document.addEventListener(
      "click",
      (e) => {
        if (!menu.current?.contains(e.target as Node)) close()
      },
      options,
    )
    document.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape") {
          close()
          menu.current?.focus()
        }
      },
      options,
    )
    matchMedia("(max-width:700px)").addEventListener("change", close, options)
    return () => stop.abort()
  }, [open])
  return (
    <header
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <nav aria-label="Primary" id="topbar">
        <Brand />
        <Links current={current} />
        <button
          id="theme"
          onClick={toggle}
          aria-label={"Switch to " + (dark ? "light" : "dark") + " mode"}
          aria-keyshortcuts="t"
        >
          <Sun />
          <Moon />
        </button>
        <button
          id="navToggle"
          ref={menu}
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="phoneNav"
          aria-label={open ? "Close menu" : "Open menu"}
        >
          <Menu />
        </button>
      </nav>
      <nav id="phoneNav" aria-label="Mobile" hidden={!open}>
        <Links current={current} />
      </nav>
    </header>
  )
}
export function FooterLinks() {
  return (
    <div id="resources">
      <Brand />
      <nav aria-label="Footer">
        <Link href="/start">Documentation</Link>
        <Link href={benchmarkPage.path}>{benchmarkPage.title}</Link>
        <Link href={changelog.path}>{changelog.title}</Link>
        <a href={github} target="_blank" rel="noreferrer">
          GitHub
        </a>
        <a href="#top">Back to top</a>
      </nav>
    </div>
  )
}

export function Page({ children, current }: NavigationProps & { children: ReactNode }) {
  return (
    <Site>
      <div className="innerPage">
        <Artwork kind="benchmark" />
        <Header current={current} />
        <div id="content" tabIndex={-1}>
          {children}
        </div>
        <footer>
          <FooterLinks />
        </footer>
      </div>
    </Site>
  )
}

const modes = ["Agent", "Terminal"]
const prompts = [`Start a ${siteName} app via https://vesseljs.com/start.md`, command]
export function Starter({ id, mode, select }: { id: string; mode: number; select: (i: number) => void }) {
  return (
    <div className="starter" id={id}>
      <div className="modes" role="tablist" aria-label={`Create a ${siteName} app`}>
        {modes.map((name, i) => (
          <button
            type="button"
            key={name}
            role="tab"
            id={id + "-" + name}
            aria-selected={mode === i}
            aria-controls={id + "-panel"}
            tabIndex={mode === i ? 0 : -1}
            onClick={() => select(i)}
            onKeyDown={(e) => {
              const k = ({ ArrowRight: 1 - i, ArrowLeft: 1 - i, Home: 0, End: 1 } as Record<string, number>)[
                e.key
              ]
              if (k === undefined) return
              e.preventDefault()
              select(k)
              document.getElementById(id + "-" + modes[k])?.focus()
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="prompt" id={id + "-panel"} role="tabpanel" aria-labelledby={id + "-" + modes[mode]}>
        <code>{prompts[mode]}</code>
        <CopyAction
          key={mode}
          value={prompts[mode]}
          label={mode ? "Copy terminal command" : "Copy agent prompt"}
        />
      </div>
    </div>
  )
}
