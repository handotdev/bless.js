import { useEffect, useRef, useState } from "react"
import { CopyAction } from "./copy-action"
import { sourceCode as source } from "./snippet"
function Code({
  index,
  title,
  open,
  asset,
}: {
  asset: (name: string) => string
  index: number
  title: string
  open: boolean
}) {
  return (
    <div id="player-code" className="editor" inert={!open}>
      <div className="file">
        <img alt="" src={asset("file.svg")} />
        app/example/page.tsx
        <CopyAction label="Copy code example" value={source} />
      </div>
      <div className="code" tabIndex={0} role="region" aria-label="Example code">
        <pre>
          {source
            .split("\n")
            .slice(3)
            .map((line, i) => (
              <span key={i}>
                {line
                  .split(
                    /("[^"]*"|\b(?:export|default|function|const|return|typeof|load|PageProps|useState|App|button)\b)/g,
                  )
                  .map((t, j) =>
                    j % 2 === 0 ? (
                      t
                    ) : /^(export|default|function|const|return|typeof)$/.test(t) ? (
                      <b key={j}>{t}</b>
                    ) : (
                      <em key={j}>{t}</em>
                    ),
                  )}
              </span>
            ))}
        </pre>
      </div>
      <div className="watch">
        data.records[<b>{index}</b>]<span>→</span>
        <em>{JSON.stringify(title)}</em>
      </div>
    </div>
  )
}
export function Machine({
  current,
  title,
  next,
  paused = false,
  asset = (name: string) => "/river/" + name,
}: {
  current: number
  title: string
  next: () => void
  paused?: boolean
  asset?: (name: string) => string
}) {
  const [open, toggle] = useState(false),
    [fast, speed] = useState(false),
    [stopped, stop] = useState(false)
  const key = useRef<HTMLButtonElement>(null),
    arm = useRef<HTMLImageElement>(null),
    label = useRef<HTMLImageElement>(null)
  const spin = useRef<Animation | null>(null)
  const previous = useRef(current)
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)")
    function change() {
      stop(media.matches)
    }
    change()
    media.addEventListener("change", change)
    const a = label.current!.animate([{ transform: "rotate(0deg)" }, { transform: "rotate(360deg)" }], {
      duration: 11000,
      iterations: Infinity,
    })
    spin.current = a
    return () => {
      a.cancel()
      media.removeEventListener("change", change)
    }
  }, [])
  useEffect(() => {
    const a = spin.current!
    const start = a.playbackRate
    const target = open || stopped || paused ? 0 : fast ? 45 / 33 : 1
    const t = performance.now()
    let frame = 0
    function step(now: number) {
      const f = paused || stopped ? 1 : Math.min(1, Math.max(0, (now - t) / 320))
      a.playbackRate = start + (target - start) * f * f * (3 - 2 * f)
      if (f < 1) frame = requestAnimationFrame(step)
    }
    step(t)
    return () => cancelAnimationFrame(frame)
  }, [open, paused, stopped, fast])
  useEffect(() => {
    const changed = previous.current !== current
    previous.current = current
    if (!changed || open || paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const cue = arm.current!.animate(
      [{ transform: "rotate(0)" }, { transform: "rotate(-10deg)", offset: 0.34 }, { transform: "rotate(0)" }],
      { duration: 480, easing: "ease-in-out" },
    )
    return () => cue.cancel()
  }, [current, open, paused])
  return (
    <div
      className={"machine" + (open ? " opened" : "")}
      onKeyDown={(e) => {
        if (e.key === "Escape" && open) {
          toggle(false)
          key.current?.focus()
        }
      }}
    >
      <div className="bay">
        <Code asset={asset} index={current} title={title} open={open} />
        <div className="shadow" />
        <div className="lid" inert={open}>
          <img className="case" alt="" src={asset("turntable.svg")} />
          <button className="platter" aria-label="Switch record" onClick={next}>
            <img alt="" src={asset("record.svg")} />
            <img ref={label} className="label" alt="" src={asset("label-" + current + ".svg")} />
          </button>
          <img ref={arm} className="arm" alt="" src={asset("arm.svg")} />
          <button
            className={"motor" + (stopped || paused ? " paused" : "")}
            disabled={paused}
            aria-label={stopped ? "Start rotation" : "Pause rotation"}
            onClick={() => stop(!stopped)}
          />
          <button
            className={"speed" + (fast ? " fast" : "")}
            aria-label={fast ? "Switch to 33 RPM" : "Switch to 45 RPM"}
            onClick={() => speed(!fast)}
          />
        </div>
      </div>
      <div className="fascia">
        <img alt="" src={asset("panel.svg")} />
        <output>
          0{current + 1}
          {"  "}
          {title}
        </output>
        <button
          ref={key}
          className="switch"
          aria-controls="player-code"
          aria-expanded={open}
          onClick={() => toggle(!open)}
        >
          <img alt="" src={asset("code.svg")} />
          <img alt="" src={asset("close.svg")} />
          <span>{open ? "Close" : "View"} code</span>
        </button>
      </div>
    </div>
  )
}
