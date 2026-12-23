import { useEffect, useRef, useState, type ReactNode } from "react"
import { Link } from "blessjs"
import { chapters } from "../lib/contents"
import "./paper.css"

function Brand() {
  return <Link className="brand" aria-label="Bless home" href="/">
    <img src="/star.svg" alt="" height="31" width="31" />Bless
  </Link>
}

function Search() {
  const modal = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [term, set] = useState("")
  const [chosen, choose] = useState(0)
  const [enabled, enable] = useState(false)
  const results = chapters.filter(c => term.trim().toLowerCase().split(/\s+/)
    .every(t => (c.title + " " + c.hint + " " + c.tags).toLowerCase().includes(t)))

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
    addEventListener("keydown",keyboard)
    return () => removeEventListener("keydown",keyboard)
  },[])
  return <>
    <button className="find" onClick={open} aria-label="Search guides" aria-keyshortcuts="Meta+k Control+k" disabled={!enabled}>
      <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5.5 5.5"/>
      </svg>
      <span>Search</span><kbd aria-hidden="true" data-keys="⌘ K"/>
    </button>
    <dialog aria-label="Find a guide" ref={modal} onClick={e=>{if(e.target === modal.current) modal.current?.close()}}>
      <div className="finder">
        <div className="field">
          <input aria-label="Search the guide" spellCheck={false} autoComplete="off" placeholder="Find a guide…"
            ref={input} value={term} onChange={e=>{set(e.target.value);choose(0)}}
            onKeyDown={e=>{
              if (!results.length) return
              if (e.key === "Enter") {
                e.preventDefault()
                modal.current?.querySelector<HTMLAnchorElement>("[data-chosen]")?.click()
              } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault()
                const i = (chosen + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length
                choose(i)
                modal.current?.querySelectorAll("a")[i]?.scrollIntoView({block:"nearest"})
              }
            }}/>
          <button onClick={()=>modal.current?.close()} aria-label="Esc · Close search">Esc</button>
        </div>
        <span className="sr" aria-live="polite">{results.length} guides. {results[chosen]?.title}</span>
        <div className="results">
          {results.map((c,i)=><Link href={c.path} key={c.path} data-chosen={chosen===i?"":undefined}
            onClick={()=>modal.current?.close()} onMouseMove={()=>choose(i)}>
            <strong>{c.title}</strong><span>{c.hint}</span>
          </Link>)}
          {!results.length && <p>No guide matches. Try “loader”, “build” or “explain”.</p>}
        </div>
      </div>
    </dialog>
  </>
}

export default function Layout({children}:{children:ReactNode}) {
  return <>
    <link rel="icon" type="image/svg+xml" href="/star.svg"/>
    <a className="skip" href="#content">Skip to content</a>
    <header className="wrap mast">
      <div className="wordmark"><Brand/><span className="version">α.1</span></div>
      <nav aria-label="Primary">
        <Link href="/start">Guide</Link>
        <Link href="/from-next">From Next.js</Link>
        <Link href="/benchmarks">Benchmarks</Link>
      </nav>
      <Search/>
    </header>
    <div id="content" tabIndex={-1}>{children}</div>
    <footer className="wrap footer">
      <Brand/><span>Built with Bless · 0.1.0-alpha.1</span>
      <Link href="/start">Quick start <span aria-hidden="true">↗</span></Link>
    </footer>
  </>
}
