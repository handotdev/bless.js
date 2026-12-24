import { useEffect, useRef, useState } from "react"
import { createRoot } from "react-dom/client"
import { Machine } from "../../examples/docs/app/machine"
import { Mark } from "../../examples/docs/app/icons"
import { drawSymbol, illustration } from "../../examples/docs/lib/river"

import { landscape } from "../../examples/docs/lib/afterglow"

const studies = [
  ["sunset", "Afterglow", 7600],
  ["deck", "Turntable", 10000],
  ["react", "React orbits", 4400],
  ["typed", "Typed loaders", 4200],
  ["route", "File-based routing", 4200],
  ["ship", "One executable", 4200],
]
const records = ["Blue Hour", "After Rain", "Melt Index", "Soft Focus"]
function Scene({ name, index, paused, manual, hold }) {
  const phase = Math.max(0, index - 2) * 925
  const ref = useRef(null)
  const elapsed = useRef(0)
  const [album, set] = useState(0)
  useEffect(() => {
    let frame = 0,
      previous = 0,
      paint
    const scene = ref.current,
      canvas = scene.querySelector("canvas")
    function size() {
      if (!canvas) return
      if (name === "sunset") {
        canvas.width = Math.round(canvas.clientWidth * devicePixelRatio)
        canvas.height = Math.round(canvas.clientHeight * devicePixelRatio)
        const dawn = landscape(canvas.getContext("2d"), canvas.width, canvas.height, true)
        paint = (ms) => dawn(paused && !ms ? 5300 : ms)
      } else {
        const river = illustration(canvas, "blood", false)
        const g = canvas.getContext("2d")

        paint = (ms) => {
          g.globalAlpha = 1
          river(ms)
          g.save()
          const scale = Math.min(canvas.width / 404, canvas.height / 404)
          g.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2)
          g.globalAlpha = 1
          const bloom = g.createRadialGradient(0, 0, 0, 0, 0, 172)
          bloom.addColorStop(0, "#ff424ec7")
          bloom.addColorStop(1, "#be0f2800")
          g.fillStyle = bloom
          g.fillRect(-180, -180, 360, 360)
          const progress = Math.min(1, elapsed.current / (studies[index][2] - 380))
          drawSymbol(g, name, ms, 0, 0, paused && !progress ? 0.44 : progress)
          g.restore()
        }
      }
      paint(elapsed.current + phase)
    }
    const obs = new ResizeObserver(size)
    obs.observe(scene)
    function tick(now) {
      const start = elapsed.current
      const t = (elapsed.current = start + (previous ? Math.min(now - previous, 80) : 0))
      previous = now
      if (paint) paint(t + phase)
      if (name === "deck") {
        const at = (ms) => start < ms && t >= ms
        if (at(1600) || at(3200) || at(7400)) set((a) => (a + 1) % records.length)
        if (at(4400) || at(8250)) scene.querySelector(".switch")?.click()
      }
      frame = requestAnimationFrame(tick)
    }
    size()
    if (!paused) frame = requestAnimationFrame(tick)
    return () => {
      obs.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [name, index, phase, paused])
  return (
    <div ref={ref} className={"scene " + name} onPointerDown={hold} onKeyDown={hold}>
      {name === "deck" ? (
        <div className="turntable">
          <Machine
            paused={paused && !manual}
            current={album}
            title={records[album]}
            next={() => set((v) => (v + 1) % records.length)}
            asset={(key) => RIVER_ASSETS[key]}
          />
        </div>
      ) : (
        <canvas aria-hidden="true" />
      )}
    </div>
  )
}
function Reel() {
  const [index, select] = useState(0)
  const [running, play] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches && !navigator.connection?.saveData,
  )
  const [active, focus] = useState(!document.hidden)
  const [manual, hold] = useState(false)
  const bar = useRef(null),
    clock = useRef(0),
    frame = useRef(null)
  const [name, title, duration] = studies[index]
  function move(n) {
    clock.current = 0
    hold(false)
    select((n + studies.length) % studies.length)
  }
  function toggle() {
    play((v) => !v)
  }
  function expand() {
    if (document.fullscreenElement) document.exitFullscreen()
    else if (frame.current.requestFullscreen) frame.current.requestFullscreen()
    else frame.current.classList.toggle("expanded")
  }
  useEffect(() => {
    const observer = new IntersectionObserver(([e]) => focus(e.isIntersecting && !document.hidden))
    observer.observe(frame.current)
    const visible = () =>
      focus(
        !document.hidden &&
          frame.current.getBoundingClientRect().bottom > 0 &&
          frame.current.getBoundingClientRect().top < innerHeight,
      )
    const media = matchMedia("(prefers-reduced-motion: reduce)")
    const change = () => {
      if (media.matches) play(false)
    }
    media.addEventListener("change", change)
    document.addEventListener("visibilitychange", visible)
    return () => {
      observer.disconnect()
      document.removeEventListener("visibilitychange", visible)
      media.removeEventListener("change", change)
    }
  }, [])
  useEffect(() => {
    let raf,
      previous = 0
    function loop(now) {
      if (previous) clock.current += Math.min(now - previous, 80)
      previous = now
      const progress = Math.min(1, clock.current / duration)
      bar.current.style.transform = "scaleX(" + progress + ")"
      if (progress === 1) move(index + 1)
      else raf = requestAnimationFrame(loop)
    }
    if (active && running) raf = requestAnimationFrame(loop)
    const key = (e) => {
      if (e.key === "ArrowRight") move(index + 1)
      if (e.key === "ArrowLeft") move(index - 1)
      if (e.key === "Escape") frame.current.classList.remove("expanded")
      if (e.code === "Space" && !e.target.closest("button")) {
        e.preventDefault()
        toggle()
      }
    }
    window.addEventListener("keydown", key)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("keydown", key)
    }
  }, [running, index, active])
  return (
    <figure ref={frame}>
      <div className="screen" role="group" aria-label={title}>
        <Scene
          key={name}
          name={name}
          index={index}
          manual={manual}
          paused={!active || !running}
          hold={() => {
            if (name === "deck") {
              hold(true)
              play(false)
            }
          }}
        />
        <div className="timeline" key={name}>
          <i ref={bar} />
        </div>
      </div>
      <figcaption>
        <Mark />
        <strong>{title}</strong>
        <small>
          0{index + 1} / 0{studies.length}
        </small>
        <nav aria-label="Playback">
          <button aria-label="Previous study" onClick={() => move(index - 1)}>
            <svg viewBox="0 0 24 24">
              <path d="M15 5l-7 7 7 7" />
            </svg>
          </button>
          <button aria-label={running ? "Pause reel" : "Play reel"} onClick={toggle}>
            <svg viewBox="0 0 24 24">
              <path
                fill="currentColor"
                stroke="none"
                d={running ? "M6 4h4v16H6zM14 4h4v16h-4z" : "M6 3l14 9-14 9z"}
              />
            </svg>
          </button>
          <button aria-label="Next study" onClick={() => move(index + 1)}>
            <svg viewBox="0 0 24 24">
              <path d="M9 5l7 7-7 7" />
            </svg>
          </button>
          <button aria-label="Toggle fullscreen" onClick={expand}>
            <svg viewBox="0 0 24 24">
              <path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6" />
            </svg>
          </button>
        </nav>
      </figcaption>
    </figure>
  )
}
createRoot(document.querySelector("main")).render(<Reel />)
