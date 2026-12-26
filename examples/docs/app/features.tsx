import { useEffect, useState } from "react"
import { Artwork, useInView } from "./artwork"
const features = [
  ["react", "Hydrate just the heart", "React for the button. HTML for the rest."],
  ["rack", "Server-side by default", "Load data and submit forms without browser JavaScript."],
  ["ship", "Ship one executable", "Bundle your app with Blood and V8. Run it without installing Node.js."],
  ["route", "File-based routing", "Your folder structure defines the URLs in your app."],
] as const

export function Timer({ ms, paused }: { ms: number; paused: boolean }) {
  const { ref, entered } = useInView<HTMLDivElement>()
  const [value, set] = useState(ms)
  useEffect(() => {
    if (!entered || paused || matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let frame = 0
    const start = performance.now()
    function count(now: number) {
      const u = Math.min(1, Math.max(0, (now - start) / 1150))
      set(ms * (1 - (1 - u) ** 2.5))
      if (u < 1) frame = requestAnimationFrame(count)
    }
    count(start)
    return () => {
      cancelAnimationFrame(frame)
      set(ms)
    }
  }, [entered, paused, ms])
  return (
    <div ref={ref} className="clock" role="img" aria-label={ms + " milliseconds"}>
      {value.toFixed(3)}<span>ms</span>
    </div>
  )
}
export function FieldGuide({ ms, version, paused }: { ms: number; version: string; paused: boolean }) {
  const [liked, set] = useState(false)
  return (
    <section id="features" className="wrap">
      <h2>
        Built for pure performance. <span>Cut overhead from the first request to the first click.</span>
      </h2>
      <div className="signals">
        <article className="native">
          <Artwork kind="blood" paused={paused} />
          <h3>Run on Blood</h3>
          <p>Blood routes requests and serves static files.</p>
          <Timer ms={ms} paused={paused} />
          <code>Linux p50 · 32 clients · {version.split("-").at(-1)}</code>
        </article>
        {features.map(([kind, title, body]) => (
          <article key={kind} className={"signal " + kind + "-card"}>
            <Artwork kind={kind} paused={paused} />
            <h3>{title}</h3>
            <p>{body}</p>
            {kind === "react" && (
              <button
                type="button"
                className="like"
                aria-label={"Like track, " + (liked ? 25 : 24) + " likes"}
                aria-pressed={liked}
                onClick={() => set(!liked)}
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill={liked ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M12 21 3 12C-3 5 6-2 12 5 18-2 27 5 21 12Z" />
                </svg>
                {liked ? 25 : 24}
              </button>
            )}
            {kind === "rack" && <code>Native form　→　0 B JS</code>}
            {kind === "route" && (
              <code>
                app/tracks/page.tsx
                <br />↳ /tracks
              </code>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
