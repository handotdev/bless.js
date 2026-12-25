// Shared by the landing page and the static benchmark reports.
const { sin, cos } = Math
export const initialTime = 5600

export function size(canvas, ctx, w, h) {
  const bounds = canvas.getBoundingClientRect()
  const d = Math.min(devicePixelRatio, 3)
  canvas.width = Math.max(1, Math.round(bounds.width * d))
  canvas.height = Math.max(1, Math.round(bounds.height * d))
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
}

export function field(g, w, h, kind) {
  let seed = 833
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const count = [83, 68, 79][kind]
  const rows = Array.from({ length: count }, (_, i) => {
    const a = (i * 2) / (count - 1) - 1
    return {
      a,
      ink: i % 7 ? "#ff3b4e" : "#ffae8c",
      alpha: (0.21 + 0.39 * rnd()) * (1 - (kind === 1 ? 0.64 : 0.97) * a * a),
      dust: Array.from({ length: kind === 0 ? 17 : 12 }, () => ({
        start: rnd(),
        speed: rnd() < 0.22 ? 2 : 1,
        offset: (rnd() - 0.5) * rnd() ** 3 * 55,
        size: 0.3 + rnd() ** 1.25,
        bright: 0.12 + 0.62 * rnd(),
        trail: rnd() < 0.054 ? 0.008 + rnd() * 0.038 : 0,
      })),
    }
  })
  const yAt = (t, j, p) => {
    const ripple = Math.sin(6.7 * t - p + j * 0.72) + 0.32 * Math.sin(10 * t - 2 * p - j)
    if (kind === 2)
      return (
        278 - 370 * t + 59 * sin(9 * t - 1.6) + j * (12 + 132 * (0.5 + 0.5 * cos(11 * t - 0.3))) + 8 * ripple
      )
    if (kind === 0) {
      const l = (t * 582 + 164) / 928
      return (
        264 -
        218 * l +
        92 * Math.sin(l * 5.2 - 0.84) +
        j * (280 - 146 * Math.sin(l * 7.9 - 1.6)) +
        65 * Math.sin(l * 6.2 + 1.49 * j) +
        16 * ripple
      )
    }
    if (kind === 1)
      return (
        200 -
        138 * t +
        67 * sin(4.5 * t - 0.92) +
        j * (16 + 95 * t * t) +
        12 * t * sin(5 * t + j) +
        10 * ripple
      )
  }
  const paint = (ms) => {
    const sec = ms / 6400,
      p = sec * 2 * Math.PI
    g.clearRect(0, 0, w, h)
    g.save()
    for (let { a, ink, alpha, dust } of rows) {
      g.strokeStyle = kind === 1 ? "#ffcab1" : ink
      g.lineWidth = 0.68
      g.globalAlpha = kind === 1 ? alpha * 0.6 : alpha
      g.beginPath()
      for (let k = 0; k <= 88; k++) g.lineTo((k * w) / 88, yAt(k / 88, a, p))
      g.stroke()
      g.strokeStyle = g.fillStyle = kind === 1 ? "#fff0c8" : "#ffb394"
      for (let dot of dust) {
        const t = (dot.start + dot.speed * sec) % 1,
          x = t * w,
          y = yAt(t, a, p)
        g.globalAlpha = dot.bright * (0.89 + 0.11 * Math.cos(23 * t + p)) * (1 - a * a * 0.56)
        g.beginPath()
        if (dot.trail) {
          g.lineWidth = 1.27
          g.moveTo(x, y)
          g.lineTo(x - w * dot.trail, yAt(t - dot.trail, a, p))
          g.stroke()
        } else {
          g.arc(x, y + dot.offset, dot.size, 0, Math.PI * 2)
          g.fill()
        }
      }
    }
    g.restore()
  }
  return paint
}

export function benchmark(canvas, g) {
  size(canvas, g, 1040, 226)
  return field(g, 1040, 226, 2)
}
