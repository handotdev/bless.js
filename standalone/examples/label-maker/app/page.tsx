import { useRef, useState, type FormEvent } from "react"
import type { LoadContext, PageProps } from "blessjs"
import { feedback, sample } from "../lib/label.server"
import "./style.css"

export function load({ request }: LoadContext) {
  const query = new URL(request.url).searchParams
  const result = feedback(query.toString() ? Object.fromEntries(query) : sample)
  return result.ok ? { label: result.label, error: "" } : { label: sample, error: result.error }
}

export default function Page({ data }: PageProps<typeof load>) {
  const preview = useRef<HTMLElement>(null)
  const [label, setLabel] = useState(data.label)
  const [error, setError] = useState(data.error)
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = Object.fromEntries(new FormData(event.currentTarget))
    setBusy(true)
    setError("")
    try {
      const response = await fetch("/api/label", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields)
      })
      const result = await response.json()
      if (response.ok && result.ok) {
        setLabel(result.label)
        history.replaceState(history.state, "", "/?" + new URLSearchParams(result.label))
        preview.current?.scrollIntoView({ block: "nearest" })
      } else {
        setError(result.error || "Couldn’t make that label.")
      }
    } catch {
      setError("Couldn’t reach the press. Try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <main>
      <title>Label maker · Bless Records</title>
      <link rel="icon" href="/star.svg" />
      <header><span><i aria-hidden="true" />Bless Records</span><small>Studio 01</small></header>
      <div className="studio">
        <section>
          <h1>Label maker</h1>
          <form action="/" method="get" onSubmit={submit}>
            <label>Track title<input name="title" defaultValue={data.label.title} maxLength={32} required /></label>
            <label>Artist<input name="artist" defaultValue={data.label.artist} maxLength={28} required /></label>
            <fieldset>
              <legend>Side</legend>
              {["A", "B"].map(side => (
                <label key={side}>
                  <input type="radio" name="side" value={side} defaultChecked={data.label.side === side} />
                  <span>{side}</span>
                </label>
              ))}
            </fieldset>
            <button disabled={busy}>{busy ? "Updating…" : "Update label"}<span aria-hidden="true">↗</span></button>
            <p role="alert">{error}</p>
          </form>
        </section>
        <figure ref={preview} aria-label="Record preview">
          <div className="vinyl">
            <output aria-live="polite" aria-label="Printed label">
              <strong className={label.title.length > 12 ? "long" : ""}>{label.title}</strong>
              <span className={label.artist.length > 18 ? "long" : ""}>{label.artist}</span>
              <small>Side {label.side}</small>
            </output>
          </div>
          <figcaption><span>7-inch single</span><span>45 rpm</span></figcaption>
        </figure>
      </div>
    </main>
  )
}
