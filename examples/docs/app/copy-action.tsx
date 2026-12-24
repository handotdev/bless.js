import { useState, useEffect } from "react"
import { CopyIcon } from "./icons"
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
