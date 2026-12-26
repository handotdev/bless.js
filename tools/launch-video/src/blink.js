import { master } from "./spec.js"
import {
  TAU,
  e,
  out,
  mix,
  sat,
  disk,
  paint,
  glow,
  local,
  zoom,
  type,
  surface,
  texture,
  rng,
  S,
  ivory,
} from "./lib.js"
let iris
const { cos, sin } = Math
function pigment() {
  const cv = surface(2400, 2400),
    g = cv.getContext("2d"),
    rand = rng(784)
  g.translate(1200, 1200)
  const bg = g.createRadialGradient(0, 0, 290, 0, 0, 1190)
  ;["#10040a", "#f86b4a", "#a31930", "#410920", "#200517", "#08050a"].forEach((c, i) =>
    bg.addColorStop(i / 5, c),
  )
  disk(g, 0, 0, 1190, bg)
  for (let i = 0; i < 8700; i++) {
    const line = []
    let a = rand() * TAU,
      d = rand(),
      chirality = rand() - 0.5
    let length = 122 + d ** 2 * 786,
      start = 317 + rand() * 53 + 32 * sin(11 * a) + 16 * sin(a * 66) + 10 * cos(a * 89),
      h = rand() ** 3
    g.beginPath()
    for (let j = 0; j <= 32; j++) {
      const u = j / 32,
        b = start + length * u,
        theta =
          a +
          0.08 * chirality * u +
          0.043 * sin(b / 149) * sin(a * 16) +
          0.01 * sin(b / 31 + a * 50) +
          0.003 * cos(b / 15 + a * 188) +
          0.004 * rand()
      const pt = [cos(theta) * b, sin(theta) * b]
      if (length > 373 && i % 4 === 1) line.push(pt)
      g.lineTo(...pt)
    }
    if (line.length) {
      // Start the light at the frame boundary along this fibre. A single
      // radial sweep would reach the short sides much later than the corners.
      const edge = line.findIndex(
        ([x, y]) => Math.abs(x + 0.043 * y) * 1.15 >= 960 || Math.abs(y - 0.043 * x) * 1.15 >= 540,
      )
      const entry = edge < 0 ? 32 : Math.min(32, edge + 1)
      vessels.push({
        line,
        entry,
        delay: (edge < 0 ? 0.087 : -0.062) + 0.042 * sin(a * 8) + 0.05 * h,
        travel: 0.355 + 0.069 * d + 0.047 * sin(3 * a),
        tint: i % 7 === 1 ? "#ff985550" : "#ff122e40",
        w: 1 + 3.1 * h,
        spark: i % 5 === 1,
      })
    }
    const dark = i % 4 === 0
    g.strokeStyle = dark
      ? "#150409"
      : i % 13 === 1
        ? "#fff5b4"
        : i % 5 === 1
          ? "#ff8b4b"
          : i % 2 === 1
            ? "#fc0e30"
            : "#fa4960"
    g.globalAlpha = dark ? 0.56 : 0.13 + 0.47 * h
    g.lineWidth = (dark ? 2.4 : 1.55) * (0.28 + 1.6 * rand())
    g.stroke()
  }
  g.globalAlpha = 1
  const hole = g.createRadialGradient(0, 0, 301, 0, 0, 465)
  ;["#080509", "#1c0814", "#6d0f18b0", "#ff641a10", "#ffb04e00"].forEach((c, i) =>
    hole.addColorStop(i / 4, c),
  )
  disk(g, 0, 0, 465, hole)
  g.globalCompositeOperation = "lighter"
  for (let i = 0; i < 7800; i++) {
    const a = TAU * rand(),
      d = 360 + rand() ** 1.65 * 684,
      rad = 0.24 + rand() ** 5 * 3.1
    g.globalAlpha = 0.07 + 0.65 * rand()
    disk(g, cos(a) * d, sin(a) * d, rad, i % 5 ? "#ff423a" : "#ffeeb1")
  }
  g.globalAlpha = 1
  glow(g, -415, -217, 308, "#ff9348", 0.59)
  glow(g, 369, 320, 280, "#ff2510", 0.7)
  g.globalCompositeOperation = "source-over"
  const sh = g.createRadialGradient(0, 0, 472, 0, 0, 1170)
  sh.addColorStop(0, "#1b020900")
  sh.addColorStop(0.85, "#0e010ada")
  sh.addColorStop(1, "#08050a")
  disk(g, 0, 0, 1190, sh)
  return cv
}
export function lids(g, f) {
  const r = 830 * f
  g.beginPath()
  g.moveTo(-190, 540)
  g.bezierCurveTo(400, 540 - r * 1.05, 1430, 540 - r * 1.39, 2110, 540)
  g.bezierCurveTo(1510, 540 + r * 0.94, 428, 540 + r * 0.95, -190, 540)
  g.closePath()
}
// Follow a subset of the actual iris fibres from the outside inward.
// Their different transit times break the leading edge into fine capillaries.
const vessels = []
function fill(g, t) {
  const radius = 935 - 670 * sat((t + 0.03) / 0.49)
  const shade = g.createRadialGradient(0, 0, radius - 116, 0, 0, radius + 151)
  shade.addColorStop(0, "#050108ac")
  shade.addColorStop(0.4, "#14020993")
  shade.addColorStop(1, "#14020900")
  local(g, 1 - e(t, 0.29, 0.49), () => disk(g, 0, 0, 1140, shade))
  local(g, 1 - e(t, 0.47, 0.74), () => {
    g.globalCompositeOperation = "lighter"
    g.lineCap = "round"
    for (const v of vessels) {
      const u = sat((t - v.delay) / v.travel)
      if (u <= 0) continue
      const x = v.entry * (1 - u),
        idx = Math.floor(x)
      const [a, b] = v.line[idx],
        [c, d] = v.line[Math.min(32, idx + 1)]
      const px = mix(a, c, x - idx),
        py = mix(b, d, x - idx)
      const pulse = 1 - e(u, 0.85, 1)
      g.beginPath()
      g.moveTo(px, py)
      for (let k = idx + 1; k <= 32; k++) g.lineTo(...v.line[k])
      g.strokeStyle = v.tint
      g.lineWidth = v.w
      g.stroke()
      if (!pulse) continue
      g.beginPath()
      g.moveTo(px, py)
      for (let k = idx + 1; k <= Math.min(idx + 3, 32); k++) g.lineTo(...v.line[k])
      g.strokeStyle = "#ff815638"
      g.lineWidth = pulse * v.w * 1.35
      g.stroke()
      if (v.spark) disk(g, px, py, 1.9 * pulse, "#ffe7bece")
    }
  })
}
const stars = rng(401)
const streaks = Array.from({ length: 810 }, (_, i) => ({
  a: stars() * TAU,
  r: stars(),
  z: stars(),
  speed: 0.56 + stars() * 0.88,
  width: 0.4 + 2.7 * stars() ** 3,
  warm: i % 5 === 0,
}))
// The inner fibres curve more steeply as they approach the dark pupil.
function sink(g, t, pull) {
  const amount = e(t, 0.33, 0.84)
  if (!amount) return
  const horizon = 319 + 95 * amount
  const dark = g.createRadialGradient(0, 0, horizon * 0.94, 0, 0, horizon * 2.15)
  dark.addColorStop(0, "#040206")
  dark.addColorStop(0.28, "#110309ce")
  dark.addColorStop(0.7, "#13020786")
  dark.addColorStop(1, "#09040700")
  local(g, amount, () => disk(g, 0, 0, horizon * 2.16, dark))
  local(g, amount, () => {
    g.globalCompositeOperation = "lighter"
    const haze = g.createRadialGradient(0, 0, horizon * 0.87, 0, 0, horizon * 1.51)
    haze.addColorStop(0, "#ff401600")
    haze.addColorStop(0.22, "#ff341dc9")
    haze.addColorStop(0.3, "#ff54394a")
    haze.addColorStop(1, "#ff243100")
    disk(g, 0, 0, horizon * 1.52, haze)
    for (let j = 0; j < 2; j++) {
      const a = -2.71 + TAU * 0.5 * j + 0.35 * pull
      const hotx = horizon * cos(a),
        hoty = horizon * sin(a)
      glow(g, hotx, hoty, horizon * 0.49, j ? "#ff3e1a" : "#ffa051", 0.66)
      glow(g, hotx, hoty, horizon * 0.23, j ? "#ff8549" : "#ffb579", 0.63)
    }
    for (const s of streaks) {
      const start = (s.r + 3 - s.speed * (0.29 * amount + 0.44 * pull)) % 1
      const length = 0.095 + 0.25 * s.z
      const fade = e(start, 0, 0.19) * (1 - e(start, 0.71, 1))
      if (fade <= 0) continue
      g.beginPath()
      for (let j = 0; j <= 13; j++) {
        const u = start + (j / 13) * length
        const r = horizon + 390 * u ** 2.5 + 15 * s.z
        const angle = s.a + amount * (3.03 / (0.81 + u) + 0.17 * s.z) + 0.49 * pull
        g.lineTo(r * cos(angle), r * sin(angle))
      }
      g.lineWidth = s.width * (1 + 0.33 * s.z)
      g.strokeStyle = s.warm ? "#ffcd88" : "#ff412c"
      local(g, fade * (0.19 + 0.78 * s.z ** 4), () => g.stroke())
    }
  })
  local(g, e(t, 0.53, 0.8), () => {
    g.globalCompositeOperation = "lighter"
    for (let i = 0; i < 130; i++) {
      const s = streaks[i]
      const angle = s.a + pull * 0.92 + s.speed * (t - 0.5) * 3
      const radius = horizon * (1 + 0.2 * s.r ** 3)
      const sweep = 0.05 + 0.85 * s.z * s.z
      g.strokeStyle = s.warm ? "#ffca88" : "#ff471f"
      g.lineWidth = s.width * 1.25
      g.beginPath()
      g.arc(0, 0, radius, angle - sweep, angle)
      local(g, 0.18 + 0.57 * (1 - s.r) ** 3, () => g.stroke())
    }
  })
  const core = g.createRadialGradient(0, 0, horizon * 0.954, 0, 0, horizon * 1.022)
  core.addColorStop(0, "#040206")
  core.addColorStop(0.56, "#060105f8")
  core.addColorStop(1, "#15030900")
  local(g, amount, () => disk(g, 0, 0, horizon * 1.024, core))
}
export default function blink(g, t, scene) {
  if (!iris) iris = pigment()
  paint(g, "#070508")
  const close = e(t, 1.72, 2),
    wake = out(t, 2, 2.77)
  const f = t < 2 ? 1 - close : wake * 1.46 + e(t, 2.19, 3.04) * 3.2
  const pull = e(t, 1.11, 1.79)
  const irisShot = t <= 2
  const form = irisShot ? e(t, 0.86, 1.48) : 1
  // Start outside the canvas. Moving the eyelid contour independently
  // of the camera lets the capillaries keep flowing as the eye takes shape.
  const outline = () => {
    const extent = 1 + 0.78 * (1 - form)
    g.save()
    g.translate(960, 540)
    g.scale(extent, extent)
    g.translate(-960, -540)
    lids(g, f)
    g.restore()
  }
  const frameScale = irisShot ? 1 - 0.36 * pull : 1
  zoom(g, 960, 540, frameScale, () => {
    g.translate(-960, -540)
    local(g, 1, () => {
      if (form > 0) {
        outline()
        g.clip()
      }
      if (!irisShot) {
        scene()
        return
      }
      const z = 1.15 + 0.167 * e(t, 0, 1.26) - 0.59 * pull
      zoom(g, 960, 540, z, () => {
        g.rotate(-0.048 + 0.036 * t + 0.16 * pull)
        // The unlit centre starts in shadow and takes shape after the first
        // wave of capillaries has crossed the borders of the frame.
        local(g, 0.09 + 0.91 * e(t, 0.02, 0.72), () => g.drawImage(iris, -1200, -1200))
        fill(g, t * 0.424)
        sink(g, 0.26 * t + 0.52 * e(t, 0.96, 2.04), pull)
      })
      const rim = g.createLinearGradient(0, 0, 0, 1080)
      rim.addColorStop(0, "#070508db")
      rim.addColorStop(0.36, "#07050800")
      rim.addColorStop(0.8, "#07050800")
      rim.addColorStop(1, "#070508aa")
      local(g, 0.06 + 0.94 * form, () => paint(g, rim, -400, -460, 2720, 2000))
      const fall = e(t, 1.36, 1.75)
      local(g, 1 - e(t, 1.4, 1.72), () =>
        zoom(g, 960, 540, (1 - 0.9 * fall) / frameScale, () => {
          type(g, "Vessel", 0, 70, master.headline, ivory, S, master.weight, -0.045)
        }),
      )
    })
    if (form > 0 && f < 1.48) {
      local(g, (1 - e(f, 1, 1.48)) * (irisShot ? form * (1 - 0.66 * pull) : 1), () => {
        outline()
        g.strokeStyle = "#ff594f"
        g.lineWidth = 1.7
        g.stroke()
      })
      local(g, (irisShot ? 0.54 * (1 - e(f, 0.04, 0.46)) : 0.54) * (1 - sat(f)), () =>
        zoom(g, 960, 540, 1, () => {
          g.scale(1, 0.17)
          glow(g, 0, 0, irisShot ? 895 + 504 * close : 895, "#fd1929", 1)
        }),
      )
    }
  })
  texture(g, 0.056)
}
