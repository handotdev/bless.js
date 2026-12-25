import { useEffect, useState } from "react"
import { Artwork, useInView } from "./artwork"
const features = [
  ["react", "Hydrate just the heart.", "Use hooks and event handlers directly in your page."],
  ["typed", "Typed loaders.", "TypeScript infers page props from your loader’s return value."],
  ["ship", "Ship one file.", "Bundle your app, assets and runtime into a single executable."],
  ["route", "File-based routing.", "Your folder structure defines the URLs in your app."],
] as const
const faces = [
  "M14 6H49L55 12V75L49 81H14L8 75V12Z",
  "M10 19L25 6H33V81M10 81H55",
  "M8 20V12L14 6H49L55 12V37L49 43H14L8 49V81H55",
  "M8 21V12L14 6H49L55 12V37L49 43H20M49 43L55 49V75L49 81H14L8 75V66",
  "M8 6V43L14 49H60M48 6V86",
  "M56 6H8V42H49L55 48V75L49 81H14L8 75V66",
  "M55 19V12L49 6H14L8 12V75L14 81H49L55 75V49L49 43H8",
  "M8 17V6H55V20L24 69V86",
  "M14 6H49L55 12V37L49 43H14L8 37V12ZM14 43L8 49V75L14 81H49L55 75V49L49 43",
  "M8 68V75L14 81H49L55 75V12L49 6H14L8 12V37L14 43H55",
]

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
  const digits = value.toFixed(3).replace(".", "")
  return (
    <div ref={ref} className="clock" role="img" aria-label={ms + " milliseconds"}>
      <svg viewBox="0 0 305 89" aria-hidden="true">
        {[0, 94, 168, 242].map((x, i) => (
          <path
            key={x}
            transform={"translate(" + x + ")"}
            d={faces[Number(digits[i])]}
            stroke="#ff96a2"
            strokeWidth="10"
            strokeLinejoin="round"
            fill="none"
          />
        ))}
        <rect x="74" y="75" width="12" height="12" fill="#ff96a2" />
      </svg>
      <img width="154" height="89" alt="" src="/river/unit.svg" />
    </div>
  )
}
export function FieldGuide({ ms, paused }: { ms: number; paused: boolean }) {
  const [liked, set] = useState(false)
  return (
    <section id="features" className="wrap">
      <h2>
        Send less JavaScript.<span>Render HTML first. Hydrate just the controls that need it.</span>
      </h2>
      <div className="signals">
        <article className="native">
          <Artwork kind="blood" paused={paused} />
          <h3>Run on Blood.</h3>
          <p>Blood routes requests and serves static files.</p>
          <Timer ms={ms} paused={paused} />
          <code>Linux p50 · 32 clients · alpha.1</code>
        </article>
        {features.map(([kind, title, body]) => (
          <article key={kind} className={"signal " + kind + "-card"}>
            <Artwork kind={kind} paused={paused} />
            <h3>
              {title}
              {kind === "ship" && <small>Experimental</small>}
            </h3>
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
            {kind === "typed" && <code>track.likes　→　number</code>}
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
