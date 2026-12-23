import { useEffect, useRef, useState, type RefObject } from "react"
import { Icon } from "./icons"

function highlight(source: string) {
  const pieces = source.split(/("[^"]*"|`[^`]*`|\b(?:export|import|from|default|const|function|type|return|async|await|new|throw)\b|<\/?[a-z]+|\b(?:load|Player|useState|PageProps|LoadContext|set|Page|Response|GET|Link)\b|\b\d+\b)/g)
  return pieces.map((word, i) => {
    if (!(i % 2)) return word
    const token = /^["`]/.test(word) ? "string" : /^<|^\d/.test(word) ? "tag" :
      /^[A-Z]|^(load|set|useState)$/.test(word) ? "function" : "keyword"
    return <span key={i} className={token}>{word}</span>
  })
}

export function CopyButton({ value, label, content }: {
  value: string
  label: string
  content: RefObject<HTMLElement | null>
}) {
  const [message, setMessage] = useState("")
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      setMessage("Copied")
    } catch {
      if (content.current) {
        const range = document.createRange()
        range.selectNodeContents(content.current)
        window.getSelection()?.removeAllRanges()
        window.getSelection()?.addRange(range)
      }
      setMessage("Select and copy")
    }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setMessage(""), 2200)
  }
  return <button type="button" className="copy" onClick={copy} aria-label={"Copy " + label} title={"Copy " + label}>
    <span role="status">{message}</span>
    <Icon name={message === "Copied" ? "tick" : "copy"} size={16}/>
  </button>
}

export function Code({value, file, terminal = false}: {value: string, file: string, terminal?: boolean}) {
  const content = useRef<HTMLElement>(null)
  return <div className="listing">
    <div className="panel-title">
      <span><Icon name={terminal ? "terminal" : "code"} size={15}/>{file}</span>
      <CopyButton value={value} label={file} content={content}/>
    </div>
    <pre tabIndex={0} aria-label={file}><code ref={content}>{terminal ? value : highlight(value)}</code></pre>
  </div>
}
