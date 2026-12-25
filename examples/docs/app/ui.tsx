import { useRef, useState, type ReactNode } from "react"

export function Copy({value,label="Copy"}:{value:string,label?:string}) {
  const [feedback, set] = useState("")
  const handle = useRef(0)
  async function copy() {
    try {
      await navigator.clipboard.writeText(value)
      set("Copied")
    } catch {
      set("Select the text to copy")
    }
    clearTimeout(handle.current)
    handle.current = window.setTimeout(()=>set(""),2400)
  }
  return <button type="button" className="copy" onClick={copy} aria-label={feedback || label}>
    {feedback ? <span role="status">{feedback}</span> : <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="7" y="7" width="10" height="10" rx="2"/><path d="M13 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h1"/>
    </svg>}
  </button>
}

function highlight(code:string) {
  const parts = code.split(/(\/\/[^\n]*|"(?:\\.|[^"\\])*"|\b(?:as|import|type|from|const|export|default|async|function|return|throw|new|await|if)\b|<\/?[a-z]+|\b(?:load|action|useState|catalog|PageProps|LoadContext|ActionContext|Link|Response|invalidate)\b)/g)
  return parts.map((part,i)=>{
    if (i%2===0) return part
    const group = part.startsWith("//") ? "note" : part[0]==='"' ? "str" : part[0]==="<" ? "tag"
      : /^[A-Z]|^(load|action|useState|catalog|invalidate)$/.test(part) ? "type" : "key"
    return <span className={group} key={i}>{part}</span>
  })
}

export function Listing({file,source,terminal=false,children}:{file:string,source:string,terminal?:boolean,children?:ReactNode}) {
  return <div className={"listing"+(terminal?" terminal":"")}>
    <div className="caption">{children ?? <span>{file}</span>}<Copy value={source} label={"Copy "+file}/></div>
    <pre tabIndex={0} aria-label={file}><code>{terminal?source:highlight(source)}</code></pre>
  </div>
}
