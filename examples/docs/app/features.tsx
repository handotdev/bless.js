import type { PointerEvent } from "react"

const features = [
  {
    title: "Write React.",
    art: "react",
    copy: "Use hooks and event handlers in a page without adding a “use client” directive.",
  },
  {
    title: "Run on Blood.",
    art: "field-blood",
    copy: "Blood routes requests in native code and serves files directly to the browser.",
  },
  {
    title: "Ship one file.",
    art: "field-standalone",
    copy: "Experimental builds bundle your app, assets and runtime in one executable.",
  },
]

function followPointer(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType === "touch") return
  const frame = event.currentTarget
  const box = frame.getBoundingClientRect()
  frame.style.setProperty("--x", String((event.clientX - box.left) / box.width - 0.5))
  frame.style.setProperty("--y", String((event.clientY - box.top) / box.height - 0.5))
}

export function FieldGuide() {
  return (
    <section id="features" aria-labelledby="field-title">
      <div className="fieldGuide">
        <h2 id="field-title">React without the ceremony.</h2>
        <div className="fieldItems">
          {features.map(({ art, title, copy }, index) => (
            <article key={art}>
              <div className="fieldArt" data-art={art} onPointerMove={followPointer}>
                <img alt="" loading="lazy" src={"/art/" + art + ".webp"} />
              </div>
              <span aria-hidden="true">0{index + 1}</span>
              <h3>{title}</h3>
              <p>{copy}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
