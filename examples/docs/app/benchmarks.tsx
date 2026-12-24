import { useEffect, useRef, useState, type CSSProperties } from "react"
import type results from "../public/benchmarks.json"
import { Replay } from "./icons"
import { Hills } from "./scenery"

const columns = ["Vessel on Blood", "Vessel on Node", "Next.js 16.5.3"]
const logos = ["blood", "node", "next"]
const measurements: Record<string, [string, number]> = {
  build: ["100 pages with type checks", 3],
  startup: ["Cold start to first click in Chrome", 2],
  edit: ["Save to repaint with state intact", 2],
  js: ["First visit, compressed with gzip", 1],
  ssr: ["Time to first byte at 32 clients", 3],
}
type Metrics = typeof results.metrics
export function Benchmarks({
  metrics,
  paused,
  toggle,
}: {
  metrics: Metrics
  paused: boolean
  toggle: () => void
}) {
  const section = useRef<HTMLElement>(null),
    table = useRef<HTMLTableElement>(null)
  const [run, replay] = useState(0)
  const [status, announce] = useState("")
  const played = useRef(false)
  const [bless, , next] = metrics.find((m) => m.key === "build")!.numbers
  const total = Math.max(bless, next)
  const finished = "Vessel took " + bless + " seconds. Next.js took " + next + " seconds."
  function start() {
    played.current = true
    if (paused) announce(finished)
    else replay((v) => v + 1)
  }
  useEffect(() => {
    const rows = new IntersectionObserver(
      (entries) => {
        for (const item of entries)
          if (item.isIntersecting) {
            item.target.classList.add("in")
            rows.unobserve(item.target)
          }
      },
      { threshold: 0.35 },
    )
    table.current!.querySelectorAll("tbody tr").forEach((row) => rows.observe(row))
    return () => rows.disconnect()
  }, [])
  useEffect(() => {
    if (played.current) return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.intersectionRatio >= 0.4) && !played.current) {
          observer.disconnect()
          start()
        }
      },
      { threshold: 0.4 },
    )
    observer.observe(section.current!)
    return () => observer.disconnect()
  }, [paused])
  useEffect(() => {
    if (!run || paused) return
    const bars = section.current!.querySelectorAll<HTMLElement>(".track i")
    const timers = section.current!.querySelectorAll("output")
    const began = performance.now()
    let frame = 0
    function paint(time: number) {
      ;[bless, next].forEach((value, i) => {
        const seconds = Math.min(value, time)
        bars[i].style.transform = "scaleX(" + seconds / total + ")"
        timers[i].textContent = seconds.toFixed(3) + " s"
      })
    }
    function step(now: number) {
      const elapsed = Math.max(0, (now - began) / 1000)
      paint(elapsed)
      if (elapsed < total) frame = requestAnimationFrame(step)
      else announce(finished)
    }
    announce("Replaying both builds.")
    step(began)
    return () => {
      cancelAnimationFrame(frame)
      paint(total)
    }
  }, [run, paused, bless, next])
  return (
    <>
      <section id="benchmarks" ref={section}>
        <button id="motion" onClick={toggle} aria-label={(paused ? "Play" : "Pause") + " motion"}>
          {paused ? "▶  Play" : "Ⅱ  Pause"} motion
        </button>
        <Hills paused={paused} />
        <div id="compare">
          <h2>100 pages in {bless.toFixed(3)} s</h2>
          <p>A clean production build with strict type checks.</p>
          <div id="rows">
            {[bless, next].map((value, i) => {
              const name = i ? "Next.js" : "Vessel"
              return (
                <div key={name} className="row">
                  <span>{name}</span>
                  <div className="track">
                    <i style={{ transform: "scaleX(" + value / total + ")" }} />
                  </div>
                  <output aria-label={name + " build time"} aria-live="off">
                    {value.toFixed(3) + " s"}
                  </output>
                </div>
              )
            })}
          </div>
          <button id="replay" onClick={start}>
            <Replay />
            <span>Replay both builds</span>
          </button>
        </div>
        <div id="status" role="status">
          {status}
        </div>
      </section>
      <section id="table">
        <h2>Benchmarks</h2>
        <p>
          <span>Lower is better ↓</span>Same record shop, same Apple M4 Pro. Each row has its own scale.
        </p>
        <div className="matrix">
          <table ref={table} aria-label="Benchmark results">
            <colgroup>
              <col style={{ width: "29.6154%" }} />
              <col style={{ width: "24.2308%" }} />
              <col style={{ width: "24.2308%" }} />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">
                  <span>Measurement</span>
                </th>
                {columns.map((name, i) => (
                  <th key={name} scope="col">
                    <span>
                      <img src={"/art/" + logos[i] + ".png"} alt="" />
                      {name}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {metrics.map(({ key, label, numbers, unit }) => {
                const [subtitle, precision] = measurements[key]
                const max = Math.max(...numbers)
                return (
                  <tr key={key}>
                    <th scope="row">
                      <b>
                        {label}
                        {key === "edit" && <mark>Preview</mark>}
                      </b>
                      <small>{subtitle}</small>
                    </th>
                    {numbers.map((value, i) => (
                      <td key={columns[i]}>
                        <span className="metricLabel" aria-hidden="true">
                          <img src={"/art/" + logos[i] + ".png"} alt="" />
                          {columns[i]}
                        </span>
                        <div style={{ "--ratio": (value / max) * 100 + "%" } as CSSProperties}>
                          <code>{value.toFixed(precision) + " " + unit}</code>
                        </div>
                      </td>
                    ))}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <small className="note">
          <span>
            Median of five runs on the same 100-page catalog. Edit to paint uses a preview build with 50 saves
            per engine.
          </span>
          <a href="/benchmarks.json" download>
            Download trial data
          </a>
        </small>
      </section>
    </>
  )
}
