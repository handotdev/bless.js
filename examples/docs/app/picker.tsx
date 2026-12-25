import { useState } from "react"
import { Link } from "vessel-react"
import { Machine } from "./machine"
import { useInView } from "./artwork"

type Album = { title: string; artist: string; art: string }
function Divider({ end = false }: { end?: boolean }) {
  const { ref, entered } = useInView<HTMLDivElement>()
  const title = end ? "End of live example" : "Live example"
  return (
    <div
      ref={ref}
      className={"cue" + (entered ? " arrived" : "")}
      data-end={end || undefined}
      role="separator"
      aria-label={title}
    >
      <span aria-hidden="true">
        {Array.from(title, (ch, i) => (
          <i key={i} style={{ animationDelay: i * 29 + "ms" }}>
            {ch}
          </i>
        ))}
      </span>
    </div>
  )
}

export function Picker({
  records,
  paused = false,
  standalone = false,
}: {
  records: Album[]
  paused?: boolean
  standalone?: boolean
}) {
  const [current, pick] = useState(0)
  const Heading = standalone ? "h1" : "h2"
  return (
    <section id="example">
      {!standalone && <Divider />}
      <div className={"turntable" + (paused ? " still" : "")}>
        <div className="tt-inner">
          <div className="library">
            <Heading>
              A loader and a hook.<span>Four records, one request.</span>
            </Heading>
            <p>
              In this live example, the loader sends all four records to your browser. Pick a record, then
              open the deck to see how React’s useState hook keeps track of your choice.
            </p>
            <div className="tracklist" role="group" aria-label="Records">
              {records.map((record, i) => (
                <button
                  type="button"
                  className="song"
                  key={record.title}
                  aria-pressed={i === current}
                  onClick={() => pick(i)}
                  onKeyDown={(e) => {
                    const dir = (
                      { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 } as Record<string, number>
                    )[e.key]
                    if (!dir) return
                    e.preventDefault()
                    const n = (i + dir + records.length) % records.length
                    pick(n)
                    e.currentTarget.parentElement!.querySelectorAll("button")[n].focus()
                  }}
                >
                  <small>0{i + 1}</small>
                  <img alt="" src={record.art} />
                  <strong>{record.title}</strong>
                  <span>{record.artist}</span>
                  <i aria-hidden="true">
                    <b />
                    <b />
                    <b />
                    <b />
                    <b />
                    <b />
                  </i>
                </button>
              ))}
            </div>
            <div className="resources">
              <Link href="/data#loaders">Read about loaders</Link>
              <a href="/record-picker.zip" download>
                Download example
              </a>
            </div>
          </div>
          <Machine
            current={current}
            title={records[current].title}
            next={() => pick((current + 1) % records.length)}
            paused={paused}
          />
        </div>
      </div>
      {!standalone && <Divider end />}
    </section>
  )
}
