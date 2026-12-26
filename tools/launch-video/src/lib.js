import { wordD } from "./glyphs.js"
const lettering = new Path2D(wordD)
export const W = 1920,
  H = 1080,
  pi = Math.PI,
  TAU = 2 * pi,
  sat = (x) => Math.max(0, Math.min(x, 1)),
  mix = (a, b, t) => a + (b - a) * t
export const p = (t, start, end) => sat((t - start) / (end - start)),
  ease = (x) => x * x * x * (x * (x * 6 - 15) + 10),
  e = (...args) => ease(p(...args)),
  out = (...args) => 1 - (1 - p(...args)) ** 4
export const rose = "#ff7184",
  ivory = "#fff3ee",
  S = "Sora"
export const left =
  "M8 78C-10 37 10 5 45 5C84 5 96 52 106 88C130 179 151 194 182 180C169 214 148 236 122 236C80 236 47 162 8 78Z"
export const right =
  "M132 119C125 91 142 48 170 21C198 -6 241 2 254 30C267 59 253 83 234 110L202 154C180 183 144 168 132 119Z"
export const paths = [new Path2D(left), new Path2D(right)]
export function local(g, alpha, fn) {
  if (alpha <= 0) return
  g.save()
  g.globalAlpha *= sat(alpha)
  fn()
  g.restore()
}
export function zoom(g, x, y, scale, fn) {
  local(g, 1, () => {
    g.translate(x, y)
    g.scale(scale, scale)
    fn()
  })
}
export function paint(g, fill, x = 0, y = 0, w = W, h = H) {
  g.fillStyle = fill
  g.fillRect(x, y, w, h)
}
export function grad(g, x, y, x2, y2, colors) {
  let v = g.createLinearGradient(x, y, x2, y2)
  colors.forEach((c, j) =>
    Array.isArray(c) ? v.addColorStop(c[0], c[1]) : v.addColorStop(j / (colors.length - 1), c),
  )
  return v
}
export function disk(g, x, y, r, c) {
  g.fillStyle = c
  g.beginPath()
  g.arc(x, y, r, 0, TAU)
  g.fill()
}
export function glow(g, x, y, r, c, a = 1) {
  local(g, a, () => {
    const v = g.createRadialGradient(x, y, 0, x, y, r)
    v.addColorStop(0, c)
    v.addColorStop(1, c + "00")
    paint(g, v, x - r, y - r, 2 * r, 2 * r)
  })
}
export function font(g, px, face, weight, track) {
  g.font = weight + " " + px + 'px "' + face + '"'
  g.letterSpacing = px * track + "px"
  g.textAlign = "center"
  g.textBaseline = "alphabetic"
}
export function type(
  g,
  s,
  x,
  y,
  px,
  color = ivory,
  face = S,
  weight = 500,
  tracking = px < 60 ? -0.025 : -0.06,
  align = "center",
) {
  font(g, px, face, weight, tracking)
  g.textAlign = align
  g.fillStyle = color
  g.fillText(s, x, y)
  return g.measureText(s).width
}
// Master artwork, measured once at 200px. All layouts scale from the same em.
export const brand = {
  icon: (149.75 * 1.05 * 260) / (231.6109026113175 * 200),
  gap: 0.22,
  baseline: 71.125 / 200,
}
export function layout(cx = 960, cy = 540, size = 96) {
  const w = size * brand.icon,
    gap = size * brand.gap
  const width = w + gap + (size * 597.4) / 200
  const x = cx - (width - w) / 2
  return { cx, cy, size, width, x, y: cy, w, tx: x + w / 2 + gap, ty: cy + size * brand.baseline }
}
export function word(g, L, fill = ivory) {
  local(g, 1, () => {
    g.translate(L.tx, L.ty)
    g.scale(L.size / 200, L.size / 200)
    g.fillStyle = fill
    g.fill(lettering)
  })
}
export function rng(seed = 47) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
}
export function surface(w, h) {
  return Object.assign(document.createElement("canvas"), { width: w, height: h })
}
let grain
export function texture(g, alpha = 0.045) {
  if (!grain) {
    grain = surface(480, 360)
    const c = grain.getContext("2d"),
      img = c.createImageData(480, 360),
      rand = rng()
    for (let n = 0; n < img.data.length; n += 4) {
      const f = rand() * 255
      img.data.set([f, f, f, 255], n)
    }
    c.putImageData(img, 0, 0)
  }
  local(g, alpha, () => {
    g.globalCompositeOperation = "overlay"
    paint(g, g.createPattern(grain, "repeat"))
  })
}
