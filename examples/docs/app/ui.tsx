import { useRef, useState } from "react"
import type measurements from "../lib/numbers.json"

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
  const parts = code.split(/(\/\/[^\n]*|"(?:\\.|[^"\\])*"|\b(?:as|import|type|from|const|export|default|async|function|return|throw|new|await|if)\b|<\/?[a-z]+|\b(?:load|useState|catalog|PageProps|LoadContext|Link|Response|invalidate)\b)/g)
  return parts.map((part,i)=>{
    if (i%2===0) return part
    const group = part.startsWith("//") ? "note" : part[0]==='"' ? "str" : part[0]==="<" ? "tag"
      : /^[A-Z]|^(load|useState|catalog|invalidate)$/.test(part) ? "type" : "key"
    return <span className={group} key={i}>{part}</span>
  })
}

export function Listing({file,source,terminal=false}:{file:string,source:string,terminal?:boolean}) {
  return <div className={"listing"+(terminal?" terminal":"")}>
    <div className="caption"><span>{file}</span><Copy value={source} label={"Copy "+file}/></div>
    <pre tabIndex={0} aria-label={file}><code>{terminal?source:highlight(source)}</code></pre>
  </div>
}

export function Results({facts}:{facts:typeof measurements}) {
  return <div className="facts">
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Performance measurements">
      <table>
        <thead><tr><th scope="col">Workload</th><th scope="col">VesselJS on Blood</th><th scope="col">VesselJS on Node.js</th><th scope="col">Next.js</th></tr></thead>
        <tbody>{facts.rows.map(([test,...numbers])=><tr key={test}>
          <th scope="row">{test}</th>{numbers.map((value,i)=><td key={i}>{value}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    <p className="footnote">{facts.note}</p>
  </div>
}
