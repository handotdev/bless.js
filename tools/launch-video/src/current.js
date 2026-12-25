import { landscape } from "./valley.js"
import { depth, follow } from "./first.js"
import { e, out, paint, glow, zoom, mix } from "./lib.js"
const { cos, sin } = Math
function haze(g, x, y, w, h, tone, a) {
  zoom(g, x, y, 1, () => {
    g.scale(w / h, 1)
    glow(g, 0, 0, h, tone, a)
  })
}
export function sky(g, t) {
  const phase = t - 4
  const heat = e(t, 14.06, 15.58) * (1 - e(t, 24.47, 27.5))
  paint(g, "#0e080d")
  haze(
    g,
    960 + 170 * sin(phase * 0.71),
    470 + 87 * cos(phase * 0.62),
    1296,
    945,
    "#78122a",
    0.13 + heat * 0.21,
  )
  haze(g, 890, 1060, 1560, 598, "#610d21", 0.19 * (1 - e(t, 24.65, 27.46)))
  if (t < 7.08) {
    // Follow the current as the narrow channel opens out below the ridgeline.
    const intro = 1 - out(t, 2, 2.81),
      tilt = e(t, 2.38, 3.47)
    const shift = follow(t),
      height = 619 - 103 * intro + 231 * tilt - shift
    const zoom = 2.08 + 0.96 * intro + 0.24 * tilt
    const drift = e(t, 2.55, 3.72)
    const vertical = mix(1, (depth + 460 - 850) / (456 * zoom), drift)
    const sunset = e(t, 3.32, 4.55)
    const light = [960, height - 2 + 104 * sunset, 109 + 45 * intro - 26 * tilt]
    const progress = e(t, 4.21, 6.14)
    landscape(g, 3 + t * 1.25, {
      height,
      zoom,
      depth: vertical,
      light,
      tilt,
      drift,
      sunset,
      progress,
      amount: 1 - e(t, 6.76, 7.36),
    })
  }
}
