import { useEffect, useRef, useState } from "react"
import { CopyIcon } from "./icons"

type Props = { prompt: string, followUp: boolean }

export function MigrationPrompt({ prompt, followUp }: Props) {
  const [state, setState] = useState<"ready" | "copied" | "manual">("ready")
  const field = useRef<HTMLTextAreaElement>(null)
  const attempt = useRef(0)
  const label = followUp ? "Copy follow-up prompt" : "Copy migration prompt"
  const instructions = followUp ? "follow-up-copy" : "migration-copy"

  useEffect(() => {
    if (state !== "copied") return
    const timer = window.setTimeout(() => setState("ready"), 2200)
    return () => window.clearTimeout(timer)
  }, [state])

  useEffect(() => {
    if (state === "manual") {
      field.current?.focus()
      field.current?.select()
    }
  }, [state])

  async function copy() {
    const id = ++attempt.current
    try {
      await navigator.clipboard.writeText(prompt)
      if (id === attempt.current) setState("copied")
    } catch {
      if (id !== attempt.current) return
      setState("manual")
      field.current?.select()
    }
  }

  return <div className="migrationPrompt">
    <div className="promptTools">
      {followUp ? <span>Follow-up prompt</span> :
        <a href="/migration.md" type="text/markdown">Read as Markdown</a>}
      <button type="button" aria-label={label} onClick={copy}>
        {state === "copied"
          ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m4 12 5 5L20 6"/></svg>
          : <CopyIcon/>}
        <span role="status">{state === "copied" ? "Copied" : label}</span>
      </button>
    </div>
    {state === "manual" ? <div className="promptBody">
      <p id={instructions}>Clipboard unavailable. Copy the selected text manually.</p>
      <textarea ref={field} readOnly rows={9} value={prompt}
        aria-label={followUp ? "Follow-up prompt" : "Migration prompt"} aria-describedby={instructions}/>
    </div> : <div className="promptBody">{prompt}</div>}
  </div>
}
