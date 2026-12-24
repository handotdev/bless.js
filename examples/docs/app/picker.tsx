import { useRef, useState } from "react"
import { Link } from "blessjs"
import { CopyAction } from "./site"
import { sourceCode } from "./snippet"

type Album = { title: string; artist: string; art: string }
export function Picker({
  records,
  paused = false,
  standalone = false,
}: {
  records: Album[]
  paused?: boolean
  standalone?: boolean
}) {
  const [current, set] = useState(0)
  const cover = useRef<HTMLImageElement>(null)
  function pick(i: number) {
    if (i === current) return
    set(i)
    if (!paused && !matchMedia("(prefers-reduced-motion: reduce)").matches)
      cover.current?.animate(
        [
          { opacity: 0.5, transform: "translateX(-2%)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 245, easing: "ease-out" },
      )
  }
  return (
    <section id="example">
      <div id="demo">
        {standalone ? <h1>Record picker.</h1> : <h2>Live example.</h2>}
        <div className="intro">
          The server sends four records. Pick one to change the cover in your browser without another data
          request.
        </div>
        <div id="shelf">
          {records.map((record, i) => (
            <button key={record.art} aria-pressed={i === current} onClick={() => pick(i)}>
              <img src={record.art} alt="" />
              <span>
                <b>{record.title}</b>
                <small>{record.artist}</small>
              </span>
              <em aria-hidden="true">0{i + 1}</em>
              <span className="eq" aria-hidden="true">
                {[8, 17, 25, 14, 20, 9].map((n) => (
                  <span key={n} style={{ height: n + "em" }} />
                ))}
              </span>
            </button>
          ))}
        </div>
        <button id="album" aria-label="Next record" onClick={() => pick((current + 1) % records.length)}>
          <img className="disc" alt="" src="/art/vinyl.webp" />
          <img className="art" ref={cover} src={records[current].art} alt={records[current].title} />
        </button>
        <div id="bridge">
          <span>How it works</span>
        </div>
      </div>
      <Source standalone={standalone} />
    </section>
  )
}
const lines = sourceCode.split("\n").slice(3)
function Source({ standalone }: { standalone: boolean }) {
  const [server, select] = useState(true)
  return (
    <section id="source">
      <div>
        <h2>
          A loader <br />
          and a hook.
        </h2>
        <div className="tabs">
          <button id="srv" aria-pressed={server} onClick={() => select(true)}>
            Server
          </button>
          <button id="cli" aria-pressed={!server} onClick={() => select(false)}>
            Browser
          </button>
        </div>
        <p id="explain">
          {server
            ? "The loader returns all four titles. TypeScript infers the page props from its return value."
            : "The hook tracks the selected record. Click the sleeve to advance to the next one."}
        </p>
        {standalone ? (
          <Link href="/docs#loaders">Read about loaders</Link>
        ) : (
          <Link href="/example">Open the full example</Link>
        )}
        <a href="/record-picker.zip" download className="withArt">
          Download with artwork
        </a>
      </div>
      <div className={"editor " + (server ? "server" : "browser")}>
        <div className="file">
          <span>&lt;/&gt;</span>
          <code>app/example/page.tsx</code>
          <CopyAction id="snippetCopy" label="Copy code example" value={sourceCode} />
        </div>
        <div className="snippet">
          {lines.map((line, i) => (
            <pre key={i} data-line={i + 1} className={i < 4 ? "loader" : i >= 5 && i <= 7 ? "local" : ""}>
              {line
                .split(
                  /("[^"]+"|\b(?:export|default|function|const|return|typeof|load|PageProps|useState|Player|button)\b)/g,
                )
                .map((token, j) =>
                  j % 2 === 0 ? (
                    token
                  ) : /^(export|default|function|const|return|typeof)$/.test(token) ? (
                    <b key={j}>{token}</b>
                  ) : (
                    <em key={j}>{token}</em>
                  ),
                )}
            </pre>
          ))}
        </div>
      </div>
    </section>
  )
}
