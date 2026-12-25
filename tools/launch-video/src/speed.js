import { e, local, rng, grad, glow } from "./lib.js"

const rand = rng(9234)
const { sin } = Math
// Adjacent threads share a bend. Their bright tips move in depth and
// accelerate naturally in projection as they approach the camera.
const fibers = [-1, 1].flatMap((side) =>
  Array.from({ length: 141 }, (_, i) => {
    const fine = i > 112
    const lane = fine ? -1.15 - rand() * 2.76 : (i + rand()) / 56.5 - 1
    const gold = rand() < 0.13
    return {
      side,
      lane,
      fine,
      gold,
      offset: rand(),
      amplitude: 0.35 + rand() ** 2 * 0.65,
      length: 0.077 + 0.41 * rand() ** 2,
      weight: 0.76 + rand() ** 2 * 1.77,
      phase: rand() * 6.28,
      rate: 0.59 + 0.41 * rand(),
    }
  }),
)
export function speed(g, t, portrait = false) {
  if (t < 7.08 || t >= 11.85) return
  const turn = e(t, 9.12, 10.05),
    fade = e(t, 7.045, 7.55) * (1 - e(t, 11, 11.82))
  const burst = 1 - e(t, 7.08, 7.84) + sin(Math.PI * turn) + e(t, 10.89, 11.67)
  const advance = (t - 7.08) * 0.96 + 0.49 * turn + 0.24 * e(t, 7.08, 7.62) + 0.47 * e(t, 10.97, 11.74)
  const bend = 0.68 - 1.42 * turn + 0.22 * sin(t * 1.84)
  const originX = 960 - 72 * bend,
    originY = 537 + 22 * bend
  const hx = portrait ? 0.685 : 1,
    hy = portrait ? 1.54 : 1
  local(g, fade, () => {
    g.globalCompositeOperation = "lighter"
    glow(g, originX, 640, 760, "#920e26", 0.067 + 0.029 * burst)
    for (const { side, lane, fine, gold, offset, amplitude, length, weight, phase, rate } of fibers) {
      const n = (fine ? lane : lane * 0.92 - 0.105 * sin(5 * lane)) + 0.025 * sin(phase + advance * 1.63)
      const path = (p) => {
        const sweep = 87 * sin(3.32 * p + n + 0.77 * advance) + side * bend * 61
        const bendX = bend * (120 * p * p - 64 * p) + 58 * p * sin(3.92 * p + advance * 0.88)
        const x = originX + hx * (bendX + side * p * (890 - 366 * n))
        const y =
          originY - side * hy * p * (355 + 297 * n - 32 * n * n + sweep + side * 40 * sin(2 * p + advance))
        return [x, y]
      }
      function ray(a, b, count) {
        const line = new Path2D()
        for (let i = 0; i <= count; i++) line.lineTo(...path(a + ((b - a) * i) / count))
        return line
      }
      const tone = gold ? "#ff8b55" : "#f51b43"
      if (!fine) {
        const u = grad(g, ...path(0.1), ...path(1.38), [
          [0, tone + "00"],
          [0.47, tone + "9a"],
          [1, tone],
        ])
        g.strokeStyle = u
        g.lineWidth = weight * 1.12
        g.globalAlpha = fade * amplitude * 0.34
        g.stroke(ray(0.08, 1.9, 82))
      }
      const z = (offset + advance * rate) % 1
      const p = 0.285 / (1.13 - z)
      const start = p / (1 + p * length * 1.61)
      const tip = path(p)
      const strength = e(p, 0.245, 0.79) * (1 - e(p, 1.66, 2.1))
      if (strength <= 0) continue
      const streak = ray(start, p, 14)
      const hot = gold ? "#ffbc88" : "#ff5160"
      const color = grad(g, ...path(start), ...tip, [
        [0, tone + "00"],
        [0.82, tone + "cf"],
        [1, hot],
      ])
      g.globalAlpha = Math.min(1, fade * strength * amplitude * (fine ? 0.65 : 0.82) * (0.95 + 0.62 * burst))
      g.lineWidth = weight * p * (fine ? 1.26 : 1.91)
      g.strokeStyle = color
      g.stroke(streak)
      if (!fine) {
        g.globalAlpha *= 0.21
        g.lineWidth *= 4.6
        g.stroke(streak)
        if (gold) glow(g, ...tip, 30 * p, "#ff4534", 1)
      }
    }
  })
}
