import { useEffect, useRef, useContext, type ReactNode } from "react"
import { Theme } from "./layout"
import { createLiquid, createMark, iconWater, gulf } from "../lib/liquid"

// Each scene has its own clock. Suspend it outside the viewport and while the tab is hidden.
function animate(
  canvas: HTMLCanvasElement,
  paused: boolean,
  draw: (time: number, resize: boolean) => void,
  interactive?: () => boolean,
) {
  let visible = false,
    request = 0,
    previous = 0,
    time = 0,
    resize = true
  function frame(now: number) {
    request = 0
    if (!visible || document.hidden) return
    if (resize || now - previous >= (interactive?.() ? 15 : 32)) {
      if (previous) time += Math.min(0.07, (now - previous) / 1000)
      previous = now
      draw(time, resize)
      resize = false
    }
    if (!paused) wake()
  }
  function wake() {
    if (visible && !request && !document.hidden) request = requestAnimationFrame(frame)
  }
  function refresh() {
    resize = true
    previous = 0
    wake()
  }
  const observer = new IntersectionObserver((entries) => {
    visible = entries[entries.length - 1].isIntersecting
    refresh()
  })
  const sizes = new ResizeObserver(refresh)
  observer.observe(canvas)
  sizes.observe(canvas)
  document.addEventListener("visibilitychange", refresh)
  return () => {
    observer.disconnect()
    sizes.disconnect()
    cancelAnimationFrame(request)
    document.removeEventListener("visibilitychange", refresh)
  }
}

export function HeroArt({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { dark } = useContext(Theme)
  const renderer = useRef<ReturnType<typeof createLiquid> | null>(null)
  const clock = useRef(1.55)
  useEffect(() => {
    const canvas = ref.current!
    try {
      renderer.current ??= createLiquid(canvas)
    } catch {
      canvas.hidden = true
      return
    }
    const start = clock.current
    return animate(canvas, paused, (t, resize) => {
      const w = canvas.clientWidth,
        h = canvas.clientHeight
      if (resize) {
        const factor = Math.min(devicePixelRatio || 1, 2, Math.max(1600, Math.min(2240, w)) / Math.max(w, h))
        canvas.width = Math.round(w * factor)
        canvas.height = Math.round(h * factor)
      }
      clock.current = start + t
      renderer.current!(clock.current, dark ? 0 : 1, w, h, w <= 700)
    })
  }, [paused, dark])
  return (
    <>
      {["dark", "light"].map((theme) => (
        <picture key={theme} className={theme === "dark" ? "night-art" : "day-art"}>
          <source media="(max-width:700px)" srcSet={"/art/phone-" + theme + ".webp"} />
          <source media="(min-width:1681px)" srcSet={"/art/wide-" + theme + ".webp"} />
          <img src={"/art/hero-" + theme + ".webp"} alt="" />
        </picture>
      ))}
      <canvas ref={ref} id="living" aria-hidden="true" width="1440" height="794" />
    </>
  )
}

export function Hills({ paused }: { paused: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const clock = useRef(0)
  useEffect(() => {
    const canvas = ref.current!,
      start = clock.current
    return animate(canvas, paused, (t, resize) => {
      if (resize) {
        const ratio = Math.min(2, 3360 / canvas.clientWidth, Math.max(1.25, devicePixelRatio || 1))
        canvas.width = Math.round(canvas.clientWidth * ratio)
        canvas.height = Math.round(canvas.clientHeight * ratio)
      }
      clock.current = start + t
      gulf(canvas, clock.current)
    })
  }, [paused])
  return <canvas aria-hidden="true" ref={ref} />
}

function useLiquidMark(paused: boolean, water: boolean) {
  const ref = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<ReturnType<typeof createMark> | null>(null)
  const fallback = useRef<HTMLImageElement>(null)
  const clock = useRef(0)
  useEffect(() => {
    const canvas = ref.current!
    const start = clock.current
    let failed = false
    const cancel = () => renderer.current?.cancel()
    window.addEventListener("blur", cancel)
    const stop = animate(
      canvas,
      paused,
      (t, resize) => {
        if (failed) return
        try {
          renderer.current ??= water ? iconWater(canvas) : createMark(canvas)
        } catch {
          failed = true
          canvas.hidden = true
          return
        }
        if (resize && !water)
          canvas.width = canvas.height = Math.min(1520, Math.round(canvas.clientWidth * 2))
        clock.current = start + t
        renderer.current.draw(clock.current)
        if (resize) {
          if (fallback.current) fallback.current.hidden = true
          else canvas.parentElement!.classList.add("ready")
        }
      },
      () => !!renderer.current?.active(),
    )
    return () => {
      renderer.current?.reset()
      window.removeEventListener("blur", cancel)
      stop()
    }
  }, [paused, water])

  function aim(e: React.PointerEvent<HTMLElement>) {
    if (!e.isPrimary || paused) return
    renderer.current?.point(e.clientX, e.clientY)
    if (!renderer.current && fallback.current) {
      const r = e.currentTarget.getBoundingClientRect()
      fallback.current.style.translate =
        ((e.clientX - r.left) / r.width - 0.5) * 6 + "% " + ((e.clientY - r.top) / r.height - 0.5) * 4 + "%"
    }
  }
  function leave() {
    renderer.current?.leave()
    if (fallback.current) fallback.current.style.translate = ""
  }
  const hover = {
    onPointerEnter: aim,
    onPointerMove: aim,
    onPointerLeave: leave,
  }
  const controls = {
    onPointerDown(e: React.PointerEvent<HTMLButtonElement>) {
      if (!e.isPrimary || e.button !== 0 || paused) return
      e.currentTarget.setPointerCapture(e.pointerId)
      aim(e)
      renderer.current?.press()
    },
    onPointerUp(e: React.PointerEvent<HTMLButtonElement>) {
      if (!e.isPrimary || paused) return
      renderer.current?.release()
      if (e.pointerType !== "mouse") leave()
    },
    onClick(e: React.MouseEvent<HTMLButtonElement>) {
      const mark = renderer.current
      if (paused || !mark) {
        const image = mark ? ref.current : fallback.current
        image?.animate([{ filter: "brightness(1.15)" }, { filter: "none" }], { duration: 200 })
      } else if (e.detail === 0) {
        mark.press(true)
        mark.release()
      }
    },
    onPointerCancel: () => renderer.current?.cancel(),
    onBlur: () => renderer.current?.cancel(),
  }
  return { ref, fallback, hover, controls }
}

export function Lake({ paused, children }: { paused: boolean; children: ReactNode }) {
  const { ref, fallback, hover, controls } = useLiquidMark(paused, true)
  return (
    <footer id="setup" {...hover}>
      <img id="sky" loading="lazy" alt="" src="/art/lake.webp" />
      <img ref={fallback} alt="" id="fallback" loading="lazy" src="/art/reflection.webp" />
      <canvas id="gem" ref={ref} width="1000" height="1000" aria-hidden="true" />
      <button id="playGem" type="button" aria-label="Make a ripple with the Bless icon" {...controls} />
      <div id="fade" />
      {children}
    </footer>
  )
}

export function LiquidMark({ paused }: { paused: boolean }) {
  const { ref, hover, controls } = useLiquidMark(paused, false)
  return (
    <div className="heroMark">
      <canvas ref={ref} aria-hidden="true" />
      {!paused && (
        <button type="button" aria-label="Stretch the liquid Bless mark" {...hover} {...controls} />
      )}
    </div>
  )
}
