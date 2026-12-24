import { useEffect, useContext, useRef, useState } from "react"
import { illustration, type Scene } from "../lib/river"
import { Theme } from "./theme"

export function Artwork({
  kind,
  paused,
  arrival = false,
  onReveal,
}: {
  kind: Scene
  paused?: boolean
  arrival?: boolean
  onReveal?: (active: boolean) => void
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const { dark } = useContext(Theme)
  const time = useRef(5600)
  useEffect(() => {
    if (arrival) time.current = 0
    else if (time.current < 3280) time.current = 5600
  }, [arrival])
  useEffect(() => {
    const canvas = ref.current!
    let paint: ((ms: number) => void) | undefined
    let frame = 0,
      previous = 0,
      visible = false
    const motion = matchMedia("(prefers-reduced-motion: reduce)")
    function tick(now: number) {
      if (arrival || now - previous >= 1000 / 60 - 1) {
        if (previous) time.current += Math.min(80, now - previous)
        previous = now
        paint?.(time.current)
        if (arrival && time.current >= 3280) onReveal?.(false)
      }
      frame = requestAnimationFrame(tick)
    }
    function refresh() {
      cancelAnimationFrame(frame)
      previous = 0
      if (paused ?? motion.matches) {
        if (arrival) onReveal?.(false)
        time.current = Math.max(time.current, 5600)
      }
      if (document.hidden || !canvas.clientWidth || !canvas.clientHeight) return
      if (!paint) paint = illustration(canvas, kind, !dark)
      paint(time.current)
      if (visible && !(paused ?? motion.matches)) frame = requestAnimationFrame(tick)
    }
    const obs = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting
      refresh()
    })
    function resizeScene() {
      paint = undefined
      refresh()
    }
    const resize = new ResizeObserver(resizeScene)
    window.addEventListener("resize", resizeScene)
    obs.observe(canvas)
    resize.observe(canvas)
    motion.addEventListener("change", refresh)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      window.removeEventListener("resize", resizeScene)
      obs.disconnect()
      resize.disconnect()
      cancelAnimationFrame(frame)
      document.removeEventListener("visibilitychange", refresh)
      motion.removeEventListener("change", refresh)
    }
  }, [kind, paused, dark, arrival, onReveal])
  return <canvas aria-hidden="true" ref={ref} className={"drawing " + kind} />
}

export function useInView<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [entered, set] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          set(true)
          observer.disconnect()
        }
      },
      { threshold: 0.35 },
    )
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return { ref, entered }
}
