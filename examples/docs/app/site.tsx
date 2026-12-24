import { useContext, useRef, useEffect, useState, type ReactNode } from "react"
import { Link } from "blessjs"
import { Mark, Sun, Moon, Menu, CopyIcon } from "./icons"
import { Theme } from "./layout"
import { chapters } from "../lib/contents"

export const github = "https://github.com/handotdev/bless.js"
function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Bless home">
      <Mark />
      Bless
    </Link>
  )
}
function Links() {
  return (
    <>
      <Link href="/docs">Documentation</Link>
      <a href="/#benchmarks">Benchmarks</a>
      <a href="/#example">Example</a>
      <a href={github} target="_blank" rel="noreferrer">
        GitHub
      </a>
    </>
  )
}
export function Header() {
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
        <Links />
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
        <Links />
      </nav>
    </header>
  )
}
export function FooterLinks() {
  return (
    <div id="resources">
      <Brand />
      <nav aria-label="Footer">
        <Link href="/docs">Documentation</Link>
        <a href={github} target="_blank" rel="noreferrer">
          GitHub
        </a>
        <a href="#top">Back to top</a>
      </nav>
    </div>
  )
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <div className="innerPage">
      <Header />
      <div id="content" tabIndex={-1}>
        {children}
      </div>
      <footer>
        <FooterLinks />
      </footer>
    </div>
  )
}

export function CopyAction({ label, value, id }: { label: string; value: string; id?: string }) {
  const [message, set] = useState("")
  useEffect(() => {
    if (!message) return
    const timer = setTimeout(() => set(""), 1600)
    return () => clearTimeout(timer)
  }, [message])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      set("Copied")
    } catch {
      set("Select the text to copy")
    }
  }
  return (
    <button
      id={id}
      type="button"
      className="copyPrompt"
      aria-label={message || label}
      title={message || label}
      onClick={copy}
    >
      {message === "Copied" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="m4 12 5 5L20 6" />
        </svg>
      ) : (
        <CopyIcon />
      )}
      <span className="copyStatus" role="status">
        {message}
      </span>
    </button>
  )
}

const modes = ["Agent", "Terminal"]
const prompts = [
  "Create and run a new Bless app using https://blessjs.com/docs",
  "npx --yes https://blessjs.com/create-bless-0.1.0-alpha.1.tgz my-app",
]
export function Starter({ id, mode, select }: { id: string; mode: number; select: (i: number) => void }) {
  return (
    <div className="starter" id={id}>
      <div className="modes" role="tablist" aria-label="Create a Bless app">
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
        <div className="payload">
          {prompts.map((text, i) => (
            <code key={text} title={text} aria-hidden={i !== mode}>
              {text}
            </code>
          ))}
        </div>
        <CopyAction
          key={mode}
          value={prompts[mode]}
          label={mode ? "Copy terminal command" : "Copy agent prompt"}
        />
      </div>
    </div>
  )
}
export function Search() {
  const modal = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [term, set] = useState("")
  const [chosen, choose] = useState(0)
  const [enabled, enable] = useState(false)
  const results = chapters.filter((c) =>
    term
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .every((t) => (c.title + " " + c.hint + " " + c.tags).toLowerCase().includes(t)),
  )

  function open() {
    set("")
    choose(0)
    modal.current?.showModal()
    input.current?.focus()
  }
  useEffect(() => {
    enable(true)
    function keyboard(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        if (modal.current?.open) modal.current.close()
        else open()
      }
    }
    addEventListener("keydown", keyboard)
    return () => removeEventListener("keydown", keyboard)
  }, [])
  return (
    <>
      <button
        className="find"
        onClick={open}
        aria-label="Search guides"
        aria-keyshortcuts="Meta+k Control+k"
        disabled={!enabled}
      >
        <svg
          aria-hidden="true"
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <circle cx="10.5" cy="10.5" r="7.5" />
          <path d="m16 16 5.5 5.5" />
        </svg>
        <span>Search</span>
        <kbd aria-hidden="true" data-keys="⌘ K" />
      </button>
      <dialog
        aria-label="Find a guide"
        ref={modal}
        onClick={(e) => {
          if (e.target === modal.current) modal.current?.close()
        }}
      >
        <div className="finder">
          <div className="field">
            <input
              aria-label="Search the guide"
              spellCheck={false}
              autoComplete="off"
              placeholder="Find a guide…"
              ref={input}
              value={term}
              onChange={(e) => {
                set(e.target.value)
                choose(0)
              }}
              onKeyDown={(e) => {
                if (!results.length) return
                if (e.key === "Enter") {
                  e.preventDefault()
                  modal.current?.querySelector<HTMLAnchorElement>("[data-chosen]")?.click()
                } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault()
                  const i = (chosen + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length
                  choose(i)
                  modal.current?.querySelectorAll("a")[i]?.scrollIntoView({ block: "nearest" })
                }
              }}
            />
            <button onClick={() => modal.current?.close()} aria-label="Esc · Close search">
              Esc
            </button>
          </div>
          <span className="sr" aria-live="polite">
            {results.length} guides. {results[chosen]?.title}
          </span>
          <div className="results">
            {results.map((c, i) => (
              <Link
                href={c.path}
                key={c.path}
                data-chosen={chosen === i ? "" : undefined}
                onClick={() => modal.current?.close()}
                onMouseMove={() => choose(i)}
              >
                <strong>{c.title}</strong>
                <span>{c.hint}</span>
              </Link>
            ))}
            {!results.length && <p>No guide matches. Try “loader”, “build” or “explain”.</p>}
          </div>
        </div>
      </dialog>
    </>
  )
}
