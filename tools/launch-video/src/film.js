import { passage } from "./passage.js"
import { splash } from "./splash.js"
import { framework, one, figures } from "./letters.js"
import { speed } from "./speed.js"
import { leading } from "./first.js"
import { closing } from "./last.js"
import { duration, sizeRatio, master, unit, topLine, bottomLine } from "./spec.js"
import { liquid, collision } from "./liquid.js"
import blink from "./blink.js"
import { sky } from "./current.js"
import {
  texture,
  e,
  rose,
  grad,
  ivory as ink,
  S,
  W,
  H,
  sat,
  local,
  surface,
  paint as fill,
  glow as halo,
  zoom as transform,
  type as text,
} from "./lib.js"
import { titles } from "./titles.js"
const canvas = document.querySelector("canvas")
const g = canvas.getContext("2d", { alpha: false })
const stats = DATA
const out = (t) => 1 - (1 - sat(t)) ** 4
const layer = (alpha, fn) => local(g, alpha, fn)
const zoom = (...args) => transform(g, ...args)
const paint = (...args) => fill(g, ...args)
const glow = (...args) => halo(g, ...args)
function label(str, x, y, align = "left") {
  return text(g, str, x, y, master.label, ink, S, master.weight, master.tracking, align)
}
function chart(metric, x, y, w, row, t, heading = "Median response time") {
  const max = Math.max(...metric.values.map((item) => item.value))
  const q = e(t, 0, 0.33)
  layer(q, () => {
    label(heading, x, y)
    label("HTML  ·  32 clients", x + w, y, "right")
  })
  const h = master.label * 0.27
  metric.values.forEach(({ id, name, value }, i) => {
    const u = t - 0.25 - 0.167 * i
    if (u < -0.11) return
    const Y = y + row * 1.29 + i * row,
      bar = Y + 0.62 * master.label
    const progress = out(u / 0.76),
      tip = x + ((w * value) / max) * progress
    const track = out((u + 0.085) / 0.65)
    const glowStrength = e(u, -0.04, 0.16) * (1 - e(u, 0.45, 0.87))
    const color = id !== "vessel" ? "#b59aa6" : rose
    layer(e(u, -0.11, 0.16), () => label(name, x, Y))
    layer(e(u, 0.12, 0.49), () =>
      label(value.toFixed(metric.precision) + " " + metric.unit, x + w, Y, "right"),
    )
    if (track > 0) paint("#412831", x, bar, w * track, h)
    if (progress <= 0) return
    paint(color, x, bar, tip - x, h)
    layer(glowStrength, () => {
      paint(
        grad(g, Math.max(x, tip - 90), bar, tip, bar, [color, i ? "#ffe9dc" : "#ffeeb1"]),
        Math.max(x, tip - 90),
        bar,
        Math.min(90, tip - x),
        h,
      )
      glow(tip, bar + h / 2, 36, i ? "#ffd4c7" : "#ff6237", i ? 0.27 : 0.64)
    })
  })
}
const outlined = Object.fromEntries(
  Object.entries(titles).map(([name, v]) => [name, v.paths.map((d) => new Path2D(d))]),
)
function caption(s, y, f) {
  layer(f, () => label(s, master.center, y, "center"))
}
function headline(name, skip = []) {
  const { cx } = titles[name]
  zoom(master.center, master.baseline, unit, () => {
    g.translate(-cx, 0)
    g.fillStyle = ink
    outlined[name].forEach((path, j) => {
      if (!skip.includes(j)) g.fill(path)
    })
  })
}
// Both drops feed a single liquid sheet, then the camera passes
// through the opening. The complete One title is typeset on the far side.
function blood(at) {
  if (at > 23.84) one(g, at, outlined, label)
  if (at > 22.81 && at < 24.67) passage(g, at)
  if (at < 22.62) {
    const { midX, midY, drops } = collision(at)
    layer(1 - e(at, 21.74, 22.16), () => headline("Blood", [2, 3]))
    caption("Written in", topLine, 1 - e(at, 21.66, 22.08))
    zoom(midX, midY, sizeRatio, () => liquid(g, at, drops, 1 - e(at, 22.45, 22.6)))
  }
  if (at > 22.22 && at < 23.42) splash(g, at)
}
// Master clock. All scene cues are in seconds from the first frame.
export function draw(second) {
  const at = Math.max(0, Math.min(second, duration))
  g.setTransform(1, 0, 0, 1, 0, 0)
  g.globalAlpha = 1
  const scene = () => {
    // Ease the background drift to a stop inside the vessel.
    sky(g, at - e(at, 22.81, 24.75))
    if (at < 7.08) leading(g, at)
    else if (at < 11.88) {
      speed(g, at)
      figures(g, at, outlined, label, stats.red, stats.time)
    }
    if (at >= 11.82 && at < 14.62) {
      layer(1 - e(at, 14.36, 14.62), () => chart(stats.metrics[0], 376.8, 210.7, 1166.4, 119.7, at - 11.82))
    }
    if (at > 14.46 && at < 19.85) framework(g, at, outlined, label)
    if (at >= 19.85) blood(at)
  }
  if (at < 2.85) blink(g, at, scene)
  else {
    if (at > 25.57) closing(g, at, scene)
    else scene()
    layer(e(at, 28.47, 29.06), () =>
      text(g, "vesseljs.com", 960, 575, master.signature, ink, S, master.weight, -0.045),
    )
    texture(g, 0.048)
  }
}
const shutter = surface(W, H),
  buffer = shutter.getContext("2d", { alpha: false })
export function frame(t) {
  const stableCut = [7.08, 19.85].every((v) => Math.abs(v - t) > 0.01)
  const sample =
    stableCut &&
    [
      [0, 5.85],
      [7.08, 13.43],
      [14.36, 18.16],
      [20.1, 21.78],
      [19.45, 19.85],
      [21.78, 24.67],
      [25.57, 27.35],
      [28.16, 28.96],
    ].some(([lo, hi]) => t > lo && t < hi)
  if (sample) {
    // A narrow shutter with denser samples keeps the rim of the fast
    // liquid sheet continuous, including at the edges of the frame.
    const splashFrame = t > 22.35 && t < 23.38,
      atomFrame = t > 14.55 && t < 17.45
    const taps = splashFrame ? 9 : atomFrame ? 7 : t > 23.36 && t < 24.49 ? 5 : 3
    const radius = splashFrame ? 0.00112 : 0.0032
    let total = 0
    for (let j = 0; j < taps; j++) {
      const phase = (2 * j) / (taps - 1) - 1
      const weight = taps === 3 ? 1 : 1 - 0.73 * phase * phase
      total += weight
      draw(t + phase * radius)
      buffer.globalAlpha = weight / total
      buffer.drawImage(canvas, 0, 0)
    }
    g.drawImage(shutter, 0, 0)
  } else draw(t)
  return canvas.toDataURL("image/jpeg", 0.965).split(",")[1]
}

export function graphic(index, portrait) {
  const metric = stats.metrics[index]
  const w = portrait ? 1440 : 1920,
    h = portrait ? 1800 : 1080,
    pad = portrait ? 126 : 376.8
  canvas.width = w
  canvas.height = h
  paint("#0f0c0e", 0, 0, w, h)
  glow(w * 0.2, h * 0.67, w * 0.64, "#840522", 0.61)
  const headline = ["Median response time", "CPU per request", "Server memory"][index]
  chart(metric, pad, portrait ? 322 : 210.7, w - pad * 2, portrait ? 203 : 119.7, 3, headline)
  const png = canvas.toDataURL("image/png").split(",")[1]
  canvas.width = W
  canvas.height = H
  return png
}

export function poster(index, portrait) {
  const w = portrait ? 1440 : 1920,
    h = portrait ? 1800 : 1080
  canvas.width = w
  canvas.height = h
  const t = [8.7, 10.58, 18.7][index]
  if (!portrait) draw(t)
  else {
    paint("#0c070c", 0, 0, w, h)
    glow(w * 0.5, h * 0.77, 1190, "#8e0625", 0.41)
    layer(1, () => {
      g.translate(w / 2 - 960, h / 2 - 540)
      if (index !== 2) {
        speed(g, t, true)
        headline(index ? stats.red + "%" : stats.time + " ms")
      } else headline("0 B")
      caption(
        ["Median HTML response", "Lower median latency vs. Next.js", "JavaScript for a native form"][index],
        bottomLine,
        1,
      )
    })
  }
  const png = canvas.toDataURL("image/png").split(",")[1]
  canvas.width = W
  canvas.height = H
  return png
}
