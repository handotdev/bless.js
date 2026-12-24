import { landscape } from "./afterglow"
// All drawings use design coordinates. The canvas backing store follows its CSS size.
const { sin, cos, PI } = Math
function size(canvas, ctx, w, h) {
  const bounds = canvas.getBoundingClientRect()
  const d = Math.min(devicePixelRatio, 3)
  canvas.width = Math.max(1, Math.round(bounds.width * d))
  canvas.height = Math.max(1, Math.round(bounds.height * d))
  ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
}

function field(g, w, h, kind) {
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
const marks = [
  "M8 78C-10 37 10 5 45 5C84 5 96 52 106 88C130 179 151 194 182 180C169 214 148 236 122 236C80 236 47 162 8 78Z",
  "M132 119C125 91 142 48 170 21C198 -6 241 2 254 30C267 59 253 83 234 110L202 154C180 183 144 168 132 119Z",
]
function mark(g, x, y, w, color) {
  g.save()
  g.translate(x - w / 2, y - (w * 120) / 260)
  g.scale(w / 260, w / 260)
  g.fillStyle = color
  for (let path of marks) g.fill(new Path2D(path))
  g.restore()
}
// Offset successive layers during a reel study. The page uses the resting pose.
function lift(progress, layer = 0) {
  const phase = Math.max(0, Math.min(1, (progress - layer * 0.09) / 0.82))
  return Math.sin(Math.PI * phase) ** 2
}

function drawStack(g, ms, progress) {
  const theta = (ms / 6400) * Math.PI * 2,
    { cos, PI } = Math
  g.save()
  const stroke = (color, a, w) => {
    g.globalAlpha = a
    g.strokeStyle = color
    g.lineWidth = w
    g.stroke()
    g.globalAlpha = 1
  }
  const grad = (x, y, x2, y2, cols) => {
    const l = g.createLinearGradient(x, y, x2, y2)
    cols.forEach((v, i) => l.addColorStop(i / (cols.length - 1), v))
    return l
  }
  {
    g.translate(442, 112)
    const gap = 33 + 6 * cos(theta)
    const top = grad(-96, -40, 70, 56, ["#fffdf9", "#ffd7cc", "#ff8986"])
    for (let k = 1; k >= -1; k--) {
      g.save()
      const spread = lift(progress, k + 1)
      g.translate(0, (gap + 12 * spread) * k)
      g.rotate(k * 0.12 * spread)
      for (let j = 16; j >= 0; j--) {
        g.save()
        g.translate(0, j - 8)
        g.scale(1, 0.51)
        g.rotate(PI / 4)
        g.beginPath()
        g.roundRect(-72, -72, 144, 144, 12)
        g.fillStyle = j === 0 ? top : "#8c0b27"
        g.fill()
        stroke(j === 0 ? "#ffe9df" : j % 3 === 0 ? "#ffb69e" : "#ff4656", 0.79, j === 0 ? 1.5 : 0.85)
        g.restore()
      }
      if (k === -1) {
        g.translate(0, -8)
        g.scale(1, 0.57)
        g.rotate(-0.22)
        mark(g, 0, 0, 55, "#cb0b29")
      }
      g.restore()
    }
  }
  g.restore()
}
const specs = ["react", "typed", "route"]
const inkSeeds = specs.map((_, k) => {
  let seed = 8735 + k
  const R = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  return Array.from({ length: 78 }, (_, n) => ({
    j: n / 38.5 - 1,
    intensity: 0.27 + 0.65 * R(),
    points: Array.from({ length: 6 }, () => [R(), R() < 0.28 ? 2 : 1, R() * 0.99 + 0.28, R() ** 6 * 19, R()]),
  }))
})
function drawEtching(g, name, ms) {
  const i = specs.indexOf(name),
    { sin, cos, PI } = Math,
    t = ms / 6400,
    ph = 2 * PI * t
  const line = (p, c, w = 1, a = 1) => {
    g.globalAlpha = a
    g.strokeStyle = c
    g.lineWidth = w
    g.stroke(p)
    g.globalAlpha = 1
  }
  const dot = (x, y, r, c, a) => {
    g.beginPath()
    g.arc(x, y, r, 0, 2 * PI)
    g.fillStyle = c
    g.globalAlpha = a
    g.fill()
    g.globalAlpha = 1
  }
  g.save()
  g.clearRect(0, 0, 494, 225)
  const glow = g.createRadialGradient(370, 114, 10, 370, 114, 221)
  glow.addColorStop(0, "#a71930")
  glow.addColorStop(0.52, "#570e20")
  glow.addColorStop(1, "#340b1900")
  g.fillStyle = glow
  g.fillRect(0, 0, 494, 225)
  // The offsets account for the two 16px gutters between the cards.
  const flow = (y, j) => {
    const u = (y + 241 * i) / 240
    return (
      377 +
      106 * cos(u * 3.4 + 0.46 + 0.17 * sin(ph)) +
      j * (83 + 59 * cos(5.2 * u - 0.1)) +
      28 * sin(u * 4.8 + 1.5 * j - ph) +
      7 * sin(5 * u - 2 * ph + 0.27 * j)
    )
  }
  g.globalCompositeOperation = "lighter"
  for (let [n, row] of inkSeeds[i].entries()) {
    const { j, intensity, points } = row
    let p = new Path2D()
    for (let y = -2; y <= 229; y += 3) p.lineTo(flow(y, j), y)
    line(p, n % 8 ? "#fb3245" : "#ffaf86", 0.54, 0.41 * intensity * (1 - j * j * 0.63))
    for (let [v, speed, r, l, a] of points) {
      let y = ((v + speed * t) % 1) * 250 - 12,
        x = flow(y, j)
      if (l > 3)
        line(
          new Path2D("M" + x + " " + y + "L" + flow(y - l * 0.36, j) + " " + (y - l * 0.36)),
          "#ffb68f",
          r,
          0.65 * a,
        )
      else dot(x, y, r, "#ffac80", a * 0.7)
    }
  }
  g.globalCompositeOperation = "source-over"

  const mask = g.createLinearGradient(0, 0, 300, 0)
  mask.addColorStop(0, "#210e16")
  mask.addColorStop(0.55, "#210e16de")
  mask.addColorStop(1, "#210e1600")
  g.fillStyle = mask
  g.fillRect(0, 0, 310, 225)
  g.restore()
  drawSymbol(g, name, ms, 369, 112)
}
// Same foreground drawing for both the homepage cards and the guide reel.
export function drawSymbol(g, name, ms, x, y, progress = 0) {
  if (name === "ship") {
    g.save()
    g.translate(x - 442, y - 112)
    drawStack(g, ms, progress)
    g.restore()
    return
  }
  const i = specs.indexOf(name),
    ph = (ms / 6400) * 2 * PI
  g.save()
  const line = (p, c, w = 1, a = 1) => {
    g.globalAlpha = a
    g.strokeStyle = c
    g.lineWidth = w
    g.stroke(p)
    g.globalAlpha = 1
  }
  const shade = (p, c) => {
    g.fillStyle = c
    g.fill(p)
  }
  const grad = (x, y, u, v, ...cs) => {
    const a = g.createLinearGradient(x, y, u, v)
    cs.forEach((c, j) => a.addColorStop(j / (cs.length - 1), c))
    return a
  }
  const polygon = (pts) => new Path2D("M" + pts.map((a) => a.join(" ")).join("L") + "Z")
  const dot = (x, y, r, c, a) => {
    g.beginPath()
    g.arc(x, y, r, 0, 2 * PI)
    g.fillStyle = c
    g.globalAlpha = a
    g.fill()
    g.globalAlpha = 1
  }
  g.translate(x, y + 3 * sin(ph - i))
  const cream = "#ffe0c3",
    ruby = "#8c001e"
  if (i === 0) {
    // Interweave the near and far halves of three elliptical rings.
    g.rotate(-0.16 + 0.075 * sin(ph) + (PI / 6) * (1 - cos(PI * progress)))
    const ellipse = (turn, front) => {
      g.save()
      g.rotate((turn * PI) / 3)
      const ring = grad(-90, -40, 91, 23, "#ff5e55", "#ffceb1", "#fff1d2", "#ff7a66", "#ff264c")
      for (let k = 9; k >= 0; k--) {
        let p = new Path2D()
        p.ellipse(-k * 0.28, k * 0.85, 89, 33 + sin(ph + turn) * 2, 0, front ? 0 : PI, front ? PI : 2 * PI)
        line(p, k === 0 ? ring : k % 2 ? "#700117" : "#fc3c42", k === 0 ? 5.4 : 5, 0.98)
      }
      const p = new Path2D()
      p.ellipse(0, 0, 89, 33 + sin(ph + turn) * 2, 0, front ? 0 : PI, front ? PI : 2 * PI)
      line(p, "#fff6df", 1, 0.84)
      const angle = (ph + turn * 2.15) % (2 * PI)
      if (angle < PI === front)
        dot(89 * cos(angle), (33 + sin(ph + turn) * 2) * sin(angle), 3.7, "#fff7dd", 1)
      g.restore()
    }
    for (let k = 0; k < 3; k++) ellipse(k, false)
    let orb = g.createRadialGradient(-5, -6, 1, 1, 1, 16)
    ;["#ffefd0", "#ff6b52", "#e60022", "#7b0016"].forEach((c, n) => orb.addColorStop(n / 3, c))
    dot(0, 0, 15, orb, 1)
    line(new Path2D("M -14 0 A 14 14 0 0 1 11 -9"), cream, 1.3)
    for (let k = 0; k < 3; k++) ellipse(k, true)
  }
  if (i === 1) {
    g.translate(0, -3)
    g.scale(0.96, 0.96)
    const iso = (x, y, z) => [x * 0.87 - y * 0.85, x * 0.42 + y * 0.43 - z]
    const face = (pts) => polygon(pts.map((p) => iso(...p)))
    const gap = 4 + 3 * sin(ph)
    for (let k = 2; k >= 0; k--) {
      const top = 48 - k * (32 + gap) + (1 - k) * 15 * lift(progress, k),
        base = top - 31
      const l = face([
        [49, 49, top],
        [49, -49, top],
        [49, -49, base],
        [49, 49, base],
      ])
      const f = face([
        [-49, 49, top],
        [49, 49, top],
        [49, 49, base],
        [-49, 49, base],
      ])
      const lid = face([
        [-49, -49, top],
        [49, -49, top],
        [49, 49, top],
        [-49, 49, top],
      ])
      shade(l, grad(0, 0, 86, 0, "#62041d", "#95011e", "#ed2042"))
      shade(f, grad(-86, 0, 0, 0, "#ff7462", "#eb0a2d", "#b90c28"))
      line(l, "#ff7063", 1)
      line(f, "#ff9b80", 1)
      for (let j = 2; j < 31; j += 2.75) {
        const y = top - j
        const pts = [iso(-49, 49, y), iso(49, 49, y), iso(49, -49, y)]
        line(new Path2D("M" + pts.join("L")), "#ff947b", 0.64, 0.72)
      }
      shade(lid, k ? "#86041d" : grad(0, -102, 0, 0, "#fff6da", "#ffc9b1", "#ff806f"))
      line(lid, cream, 1.1)
      if (!k) {
        g.save()
        g.transform(0.87, 0.42, -0.85, 0.43, 0, -top)
        g.fillStyle = "#9e0921"
        g.font = "800 52px Inter, Arial, sans-serif"
        g.textAlign = "center"
        g.fillText("TS", 0, 20)
        g.restore()
      }
      for (let j = 0; j < 3; j++)
        dot(-72 + j * 8, 9 + j * 4 - top + 12, 1.63, cream, 0.52 + 0.48 * cos(ph + k - j))
    }
  }
  if (i === 2) {
    g.transform(0.94, -0.284, 0, 0.91, -9, 3)
    let back = new Path2D("M-80 46V-84H-22L-7-68H72V46Z")
    shade(back, grad(-80, -80, 70, 42, "#ff9271", "#ff2143", "#81071d"))
    line(back, cream, 1)
    for (let j = 0; j < 3; j++) {
      const y = -56 + 6 * j - 4 * sin(ph + j * 0.72) - (29 - j * 4) * lift(progress, j)
      let page = polygon([
        [-72 + j * 3, y],
        [67 + j * 3, y],
        [67 + j * 3, 45],
        [-72 + j * 3, 45],
      ])
      shade(page, j === 2 ? "#ffe6ca" : "#ffb8a2")
      line(page, "#ed564e", 0.9)
    }
    const opening = lift(progress)
    g.translate(0, 65)
    g.transform(1, 0, -0.17 * opening, 1 - 0.16 * opening, 0, 0)
    g.translate(0, -65)
    for (let h = 0; h <= 12; h++) {
      let face = polygon([
        [-79 + h, -31 - h * 0.55],
        [77 + h, -31 - h * 0.55],
        [84 + h, 65 - h * 0.55],
        [-72 + h, 65 - h * 0.55],
      ])
      shade(face, h < 12 ? ruby : grad(-60, -37, 68, 61, "#ff8164", "#ff3246", "#de082b", "#90001f"))
      line(face, h === 12 ? cream : "#ff705b", h === 12 ? 1.12 : 0.66)
    }
    for (let k = 0; k < 11; k++)
      line(new Path2D("M" + (-62 + k * 0.16) + " " + (34 + k * 2) + " l153 0"), "#ff9b86", 0.55, 0.65)
    g.save()
    g.transform(1, 0, 0.07, 1, 11, 10)
    line(new Path2D("M-13 -9L-23 0L-13 9 M13 -9L23 0L13 9 M5 -16L-5 16"), cream, 4)
    g.restore()
  }
  g.restore()
}

export function illustration(canvas, kind, light) {
  const g = canvas.getContext("2d")
  if (kind === "hero") return hero(canvas, g, light)
  if (kind === "sunset") {
    size(canvas, g, canvas.clientWidth, canvas.clientHeight)
    return landscape(g, canvas.width, canvas.height)
  }
  const [w, h] =
    kind === "blood"
      ? [582, 466]
      : kind === "benchmark"
        ? [1040, 226]
        : kind === "ship"
          ? [582, 225]
          : [494, 225]
  size(canvas, g, w, h)
  if (kind === "blood" || kind === "benchmark") return field(g, w, h, kind === "blood" ? 0 : 2)
  if (kind === "ship") {
    const river = field(g, w, h, 1)
    const fade = g.createLinearGradient(0, 0, 380, 0)
    fade.addColorStop(0, "#0000")
    fade.addColorStop(0.52, "#0002")
    fade.addColorStop(1, "#000")
    return (ms) => {
      river(ms)
      g.save()
      g.globalCompositeOperation = "destination-in"
      g.fillStyle = fade
      g.fillRect(0, 0, w, h)
      g.restore()
      drawSymbol(g, "ship", ms, 442, 112)
    }
  }
  return (ms) => drawEtching(g, kind, ms)
}

// Terraces pick up warm horizon light, then deepen toward the viewer.
function dawn(t) {
  const u = Math.min(1, t)
  return (
    "rgb(" + Math.round(255 - 122 * u) + "," + Math.round(122 - 101 * u) + "," + Math.round(91 - 25 * u) + ")"
  )
}
function hero(c, ctx, daylight) {
  let light = daylight
  const terrain = document.createElement("canvas"),
    ground = terrain.getContext("2d")
  const width = c.clientWidth,
    height = c.clientHeight
  const mobile = width <= 700
  const scale = mobile ? Math.max(0.54, width / 810) : Math.min(1, Math.max(0.78, width / 1310))
  const left = width / 2 - (mobile ? 1027 : width < 1180 ? 665 : 720) * scale
  const top = mobile ? c.parentElement.offsetHeight - 169 - 431 * scale : 0
  const scene = Math.ceil((width - left) / scale),
    origin = left / scale,
    base = (innerHeight - top) / scale - 900
  let dark = light ? "#fff8f5" : "#0f0c0e"
  size(c, ctx, width, height)
  ctx.translate(left, top)
  ctx.scale(scale, scale)
  const d = Math.min(devicePixelRatio, 3)
  terrain.width = Math.ceil(scene * scale * d)
  terrain.height = Math.ceil(900 * scale * d)
  ground.setTransform(terrain.width / scene, 0, 0, terrain.height / 900, 0, 0)
  const clamp = (x) => Math.min(1, Math.max(0, x)),
    mix = (a, b, t) => a + (b - a) * t
  function ease(a, b, x) {
    const t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
  let seed = 61818
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const threads = Array.from({ length: 99 }, (_, i) => ({
    j: (i + r()) / 49.5 - 1,
    w: 0.45 + r() * 0.68,
    ink: ["#ff2249", "#ff5366", "#ff8469", "#ff2948", "#ff3748"][i % 5],
    alpha: 0.24 + r() * 0.45,
    glints: Array.from({ length: 13 }, () => ({
      u: r(),
      v: 0.064 + 0.17 * r(),
      s: 0.32 + r() ** 2 * 1.36,
      l: r() > 0.84 ? r() ** 2 * 32 + 4 : 0,
      a: 0.15 + 0.67 * r(),
      z: (r() - 0.5) * r() ** 3 * 105,
    })),
  }))
  function glow(x, y, w, h, from, to, alpha) {
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(w, h)
    let g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
    if (light) {
      g.addColorStop(0, w < 45 ? "#fff5b4" : "#ffbb6d")
      g.addColorStop(0.25, "#ff836587")
      g.addColorStop(1, "#ff8b7000")
    } else {
      g.addColorStop(0, from)
      g.addColorStop(0.38, to)
      g.addColorStop(1, "#75001b00")
    }
    ctx.globalAlpha = alpha
    ctx.fillStyle = g
    ctx.fillRect(-1, -1, 2, 2)
    ctx.restore()
  }

  // The terraces and the streams share a depth coordinate, with the origin at the sun.
  const tau = 2 * PI
  function channel(t, phase) {
    const swing = sin(9 * t - phase),
      small = sin(14 * t - 2 * phase + 0.3)
    const width = 148 * t ** 1.63 + 23 * t * cos(11 * t)
    return {
      x:
        1027 +
        211 * t ** 1.63 * sin(6.7 * t + 0.1 + 0.18 * sin(phase)) +
        16 * t * sin(11 * t) +
        t * (9 * swing + 4 * small) +
        17 * sin((PI * t) / 0.47) * Math.exp(-t * 1.35) -
        14 * sin(16 * t) * Math.exp(-t * 2.7),
      y: 431 + 456 * t ** 1.23,
      w: (width + 10 * t) * (1 + 0.123 * cos(9 * t - phase - 0.7)),
    }
  }
  const shelves = Array.from({ length: 54 }, (_, i) => {
    const f = i / 47,
      t = (308 / 456) ** (1 / 1.23) * f ** (1.5 / 1.23)
    const sides = [-1, 1].map((side) =>
      Array.from({ length: 120 }, (_, k) => {
        const distance = 15.16 * k,
          frac = Math.min(distance, 502) / 720,
          xx = 570 + (side * distance) / 1.263
        const waves = sin(xx / 61 + 4 * f) + sin(xx / 121 - 6 * f) + 0.28 * cos(xx / 33 + f * 6)
        const lift =
          side === 1
            ? (168 * ease(95, 465, distance) ** 1.55 - 42 * ease(462, 750, distance)) * (1 - 0.78 * f)
            : 0
        const elevation =
          lift +
          0.79 *
            ((340 - 275 * f) * frac ** 1.6 + (108 * sin(frac * 4 - 4 * f + 0.1) + waves * 39) * frac ** 0.8)
        return {
          distance,
          elevation,
          atten: Math.exp(-distance / 185),
          delay: distance * 0.009,
          light: r() > 0.87 ? r() : 0,
          size: 2 + r() * 13,
          strut: r() < 0.25,
        }
      }),
    )
    return { f, t, sides, ink: "rgb(" + Math.round(86 - 69 * f) + ",7," + Math.round(33 - 16 * f) + ")" }
  })

  function drawBanks(phase, s) {
    const g = ground
    sunrise(g, phase)
    const bed = []
    for (const { f, t, sides, ink } of shelves) {
      const ch = arrival(t, phase, s),
        front = 9 * t - phase,
        spread = ch.w + 1 + 6 * t

      const opening = ease(2.84, 3.59, s)
      ch.x = mix(1027, ch.x, opening)
      bed.push([ch.x - spread, ch.y, ch.x + spread])
      for (let side of [-1, 1]) {
        const pts = sides[side === 1 ? 1 : 0]
        const x0 = ch.x + spread * side
        let x = x0,
          y = ch.y
        g.beginPath()
        g.moveTo(x, y)
        const shift = x0 - 1027
        for (let p of pts) {
          const { distance, atten, delay, elevation } = p
          const sway = sin(front + delay)
          x = 1027 + side * distance + shift * Math.exp(-distance / 365) + 12 * (1 - atten) * sway
          g.lineTo(x, y)
          y =
            ch.y -
            elevation +
            (1 - atten) * (side * 12 * sway + 6 * sin(2 * front + delay * 1.6)) -
            12 * Math.sin(delay) * (0.5 + 0.5 * cos(front + 0.4)) * atten
          g.lineTo(x, y)
          p.x = x
          p.y = y
          if (x > scene + 16 || x < 436) break
        }
        g.globalAlpha = light ? 0.92 : 0.73
        g.fillStyle = light ? dawn(f) : ink
        g.lineTo(x, 790)
        g.lineTo(x0, 790)
        g.fill()
        // Only the top edge of each ledge catches the light.
        g.beginPath()
        g.moveTo(x0, ch.y)
        let prev = ch.y
        for (let p of pts) {
          if (p.x == null) break
          g.lineTo(p.x, prev)
          g.lineTo(p.x, p.y)
          prev = p.y
          if (p.x > scene + 16 || p.x < 436) break
        }
        g.strokeStyle = light ? "#ffdfba" : "#ff434d"
        g.lineWidth = 0.72
        g.globalAlpha = 0.66 + 0.11 * sin(front * 2)
        g.stroke()
        for (let p of pts) {
          if (p.x == null || p.x > scene + 16 || p.x < 436) break
          if (p.strut) {
            g.fillStyle = "#ff2549"
            g.globalAlpha = 0.38
            g.fillRect(p.x, p.y, 0.65, 13)
          }
          if (p.light) {
            const shimmer = 0.5 + 0.5 * cos(2 * front + p.delay + 7 * p.light)
            g.fillStyle = light ? "#ffebc5" : "#ffc49f"
            g.globalAlpha = 0.14 + 0.74 * shimmer ** 3
            g.fillRect(p.x, p.y, side * p.size, 1 + 2 * p.light)
          }
        }
      }
    }
    // The slit between the banks opens with the channel, including on tight turns.
    g.beginPath()
    for (let p of bed) g.lineTo(p[0], p[1])
    for (let i = bed.length - 1; i >= 0; i--) g.lineTo(bed[i][2], bed[i][1])
    g.closePath()
    const water = g.createLinearGradient(0, 431, 0, 778)
    for (let [a, c] of light
      ? [
          [0, "#ffdb68"],
          [0.11, "#ff6441"],
          [0.46, "#e32540"],
          [1, "#9b0647"],
        ]
      : [
          [0, "#ffb576"],
          [0.11, "#eb2740"],
          [0.42, "#9b0827"],
          [0.86, "#480e1c"],
          [1, "#270e14"],
        ])
      water.addColorStop(a, c)
    g.fillStyle = water
    g.globalAlpha = ease(3.33, 3.64, s)
    g.fill()
    g.strokeStyle = "#ff7276"
    g.globalAlpha = 0.69 * ease(3.36, 3.74, s)
    g.lineWidth = 0.8
    g.stroke()
    if (s < 4.04) {
      g.save()
      const edge = 431 + (s - 3.18) * 440
      const mask = g.createLinearGradient(0, edge - 32, 0, edge + 88)
      mask.addColorStop(0, dark + "00")
      mask.addColorStop(1, dark)
      g.fillStyle = mask
      g.globalAlpha = 1
      g.fillRect(0, 0, scene, 900)
      g.restore()
    }
    g.globalAlpha = 1
    edges(g, 1)
  }
  const stars = Array.from({ length: 930 }, () => ({
    x: 520 + 930 * r(),
    y: 443 * r(),
    radius: 0.22 + 0.96 * r() ** 3,
    alpha: r() ** 2 * 0.72,
    offset: tau * r(),
  }))
  function grad(g, x, y, u, v, stops) {
    const ramp = g.createLinearGradient(x, y, u, v)
    for (const [a, col] of stops) ramp.addColorStop(a, col)
    return ramp
  }
  function sunrise(g, phase) {
    g.save()
    g.fillStyle = dark
    g.fillRect(0, 0, scene, 900)
    g.translate(1027, 432)
    g.transform(710, -111, 0, 468, 0, 0)
    const sky = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    for (const [a, col] of light
      ? [
          [0, "#fffeed"],
          [0.09, "#ffdf94"],
          [0.22, "#ff9b67"],
          [0.41, "#ff8176"],
          [0.61, "#ffb6a4"],
          [0.8, "#ffe0cf"],
          [1, dark],
        ]
      : [
          [0, "#ffe0a2"],
          [0.065, "#ff9770"],
          [0.16, "#fc4947"],
          [0.32, "#d31731"],
          [0.55, "#860523"],
          [0.78, "#360d1c"],
          [1, dark],
        ])
      sky.addColorStop(a, col)
    g.fillStyle = sky
    g.fillRect(-1, -1, 2, 2)
    g.restore()
    g.save()
    g.translate(1450, 50)
    g.scale(640, 365)
    const haze = g.createRadialGradient(0, 0, 0, 0, 0, 1)
    haze.addColorStop(0, light ? "#ffc9b590" : "#a21030b5")
    haze.addColorStop(0.54, light ? "#ffa28f33" : "#8e061f50")
    haze.addColorStop(1, "#75001b00")
    g.fillStyle = haze
    g.fillRect(-1, -1, 2, 2)
    g.restore()
    g.fillStyle = light ? "#fffde5" : "#ffbe91"
    for (const star of stars) {
      g.globalAlpha =
        star.alpha * (0.21 + 0.79 * ease(50, 150, star.y)) * (0.75 + 0.25 * sin(phase + star.offset))
      g.beginPath()
      g.arc(star.x, star.y, star.radius, 0, tau)
      g.fill()
    }
    g.globalAlpha = 1
  }
  function edges(g, strength) {
    g.save()
    g.globalAlpha = strength
    const clear = dark + "00"
    g.fillStyle = grad(g, 0, 0, 0, 900, [
      [0, dark + "55"],
      [0.08, dark + "35"],
      [0.2, clear],
      [0.61, clear],
      [0.71, dark + "2b"],
      [0.802, dark + "aa"],
      [0.855, dark],
      [1, dark],
    ])
    g.fillRect(0, 0, scene, 900)
    g.fillStyle = grad(g, 0, 0, 1440, 0, [
      [0, dark],
      [0.36, dark],
      [0.445, dark + "f2"],
      [0.49, dark + "ba"],
      [0.56, dark + "39"],
      [0.628, clear],
    ])
    g.fillRect(0, 0, scene, 900)
    g.restore()
  }
  function meter(s) {
    const u = clamp(s / 0.93),
      f = 0.32 * u + 0.68 * ease(0, 1, u)
    const x = 620,
      end = x + 200 * f
    ctx.save()
    ctx.globalAlpha = 1 - ease(1.01, launch, s)
    ctx.fillStyle = "#483038"
    ctx.fillRect(x, 441, 200, 2)
    for (let i = 0; i <= 20; i++) {
      ctx.fillStyle = i <= 20 * f ? "#e7877a99" : "#503039"
      ctx.fillRect(x + i * 10, 435 - (i % 5 ? 2 : 5), 1, i % 5 ? 2 : 5)
    }
    ctx.fillStyle = grad(ctx, x, 0, end + 0.1, 0, [
      [0, "#b31839"],
      [0.64, "#ff4959"],
      [1, "#ffcca5"],
    ])
    ctx.fillRect(x, 441, end - x, 2)
    ctx.globalCompositeOperation = light ? "source-over" : "lighter"
    glow(end, 442, 39, 24, "#c42736", "#720922", 0.49 * ctx.globalAlpha)
    ctx.globalCompositeOperation = "source-over"
    ctx.fillStyle = "#ffefd3"
    ctx.fillRect(end - 1, 439, 2, 6)
    ctx.fillStyle = "#ffb9ae"
    ctx.textAlign = "center"
    ctx.font = '500 13px "Geist Mono"'
    ctx.fillText(Math.floor(f * 100) + "%", 720, 470)
    ctx.restore()
  }
  const launch = 1.22,
    crest = 2.96
  // Trace the incoming arc by distance so the steep middle bend never speeds up the tip.
  function sweep(t) {
    const endY = (Math.max(innerHeight, top + scale * 480) - top) / scale
    return [1027 - (1027 + origin + 12) * t, 431 + (endY - 431) * t - 54 * sin(tau * t)]
  }
  const distance = [0]
  for (let i = 1; i <= 240; i++) {
    const a = sweep(i / 240),
      b = sweep((i - 1) / 240)
    distance.push(distance[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1]))
  }
  function leadDepth(s) {
    if (s >= crest) return 0
    const u = clamp((s - launch) / (crest - launch))
    // Build speed gently, peak just before halfway and spend longer coasting home.
    const progress = u * u * (3 - 2 * u) + 1.4 * u * u * (1 - u) * (1 - u)
    const target = (1 - progress) * distance[240]
    let i = 1
    while (i < 240 && distance[i] < target) i++
    return (i - 1 + (target - distance[i - 1]) / (distance[i] - distance[i - 1])) / 240
  }
  function settle(t, s) {
    return ease(2.62 + t * 0.66, 3.58 + t * 0.64, s)
  }
  function arrival(t, phase, s) {
    const b = settle(t, s)
    const ch = channel(t, phase)
    if (b === 1) return ch
    const [x, y] = sweep(t)
    // Place the tail at the viewport corner. The tip still meets the same horizon.

    return { x: mix(x, ch.x, b), y: mix(y, ch.y, b) + t * 60 * sin(PI * b), w: ch.w * b }
  }
  function render(ms, day) {
    light = day
    dark = day ? "#fff8f5" : "#0f0c0e"
    const s = ms * 0.001,
      land = ease(2.48, 3.71, s),
      phase = ((s - 5.6) * tau) / 6.4
    ctx.globalAlpha = 1
    ctx.save()
    ctx.resetTransform()
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.restore()
    if (s < launch) {
      ctx.save()
      ctx.translate((width / 2 - left) / scale, (innerHeight / 2 - top) / scale)
      ctx.scale(1 / scale, 1 / scale)
      ctx.translate(-720, -450)
      meter(s)
      ctx.restore()
    }
    if (land > 0) {
      drawBanks(phase, s)
      ctx.save()
      ctx.globalAlpha = land
      ctx.drawImage(terrain, 0, 0, scene, 900)
      ctx.restore()
    }
    if (s > launch) {
      const first = leadDepth(s),
        flare = 1 - ease(3.05, 3.78, s)
      // Sample the common spine once for every depth, then offset individual filaments.
      const spine = Array.from({ length: 169 }, (_, i) => {
        const t = i / 168,
          b = settle(t, s)
        const ch = arrival(t, phase, s)
        const fan =
          (10 + 207 * t ** 1.54) * ease(0, 0.27, t - first) * (0.19 + 0.81 * ease(0.02, 0.68, 1 - first))
        return [ch.x, ch.y, fan * (1 - b), ch.w]
      })
      const point = (t, j) => {
        const i = Math.min(167, Math.floor(t * 168)),
          f = t * 168 - i,
          a = spine[i],
          z = spine[i + 1]
        const fan = mix(a[2], z[2], f),
          w = mix(a[3], z[3], f)
        return [
          mix(a[0], z[0], f) + fan * j * 0.18 + w * (j + 0.092 * (1 - j * j) * sin(11 * t + 2 * j - phase)),
          mix(a[1], z[1], f) + fan * (j + 0.13 * sin(9 * t + 2 * j - s * 3)),
        ]
      }
      ctx.globalCompositeOperation = light ? "source-over" : "lighter"
      const [hx, hy] = point(first, 0)
      const power = ease(launch, launch + 0.32, s) * flare
      if (power) {
        glow(hx, hy, 420, 236, light ? "#ffbc74" : "#640316", light ? "#ff857b" : "#3d0611", power * 0.49)
        glow(hx, hy, 129, 54, light ? "#ff9944" : "#910d15", light ? "#ff5646" : "#580917", power * 0.48)
      }
      for (const { j, ink, w, alpha, glints } of threads) {
        const start = first + first * (1 - first) * 0.12 * j * j
        ctx.beginPath()
        for (let p = 0; p <= 96; p++) {
          let [x, y] = point(start + ((1 - start) * p) / 96, j)
          if (!p) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        }
        ctx.globalAlpha = alpha * (light ? 0.78 : 0.51 - 0.13 * land)
        ctx.lineWidth = w
        ctx.strokeStyle = light ? (j > 0.5 ? "#b5043e" : j < -0.24 ? "#ffbb5c" : "#ff6247") : ink
        ctx.stroke()
        ctx.fillStyle = ctx.strokeStyle = light ? (land > 0.5 ? "#fffab9" : "#bb092f") : "#ffbd90"
        for (let g of glints) {
          const t = (g.u + 10 + ((s - 2) / 6.4) * (g.v > 0.187 ? 2 : 1) + first * 0.86) % 1
          if (t <= start) continue
          let [x, y] = point(t, j)
          let off = g.z * t ** 0.6
          ctx.globalAlpha = g.a * (0.78 + 0.22 * sin(t * 24 + phase * 2)) * ease(0, 0.085, t - start)
          ctx.beginPath()
          if (g.l) {
            const [xx, yy] = point(Math.min(t + g.l / 1100, 1), j)
            ctx.moveTo(x, y + off)
            ctx.lineTo(xx, yy + off)
            ctx.lineWidth = g.s + 0.23
            ctx.stroke()
          } else {
            ctx.arc(x, y + off, g.s, 0, PI * 2)
            ctx.fill()
          }
        }
      }
      if (power) {
        const bloom = Math.exp(-((s - crest) ** 2) / 0.071)
        glow(hx, hy, 26 + 143 * bloom, 12 + 36 * bloom, "#ffaf62", "#df2113", power)
        glow(hx, hy, 7 + 27 * bloom, 5 + 12 * bloom, "#fffada", "#ffb46e", power)
      }
      if (land) {
        glow(1027, 431, 162, 20, "#ff8b38", "#ff4c16", land * (0.46 + 0.05 * cos(phase)))
        glow(1027, 431, 49, 3, "#ffedab", "#ff7234", land * 0.89)
      }
      ctx.globalCompositeOperation = "source-over"
      ctx.globalAlpha = 1
    }
    if (s > 2.58 && s < 3.82) {
      ctx.save()
      const u = ease(2.58, 3.27, s)
      ctx.globalAlpha = u * (1 - ease(3.28, 3.82, s))
      const floor = 900 + base * (1 - u)
      ctx.fillStyle = grad(ctx, 0, floor - 250, 0, floor, [
        [0, dark + "00"],
        [0.94, dark],
      ])
      ctx.fillRect(-origin, floor - 250, width / scale, height / scale)
      ctx.restore()
    }
    if (s > 3.04) edges(ctx, ease(3.04, 3.81, s))
  }
  // Run the same arrival for both themes. Dissolve between synchronized banks
  // only during the handoff so no second scene is allocated at steady state.
  let nightFrame
  return (ms) => {
    const sunrise = daylight ? ease(3280, 4040, ms) : 0
    if (sunrise === 0 || sunrise === 1) {
      nightFrame = undefined
      render(ms, sunrise === 1)
      return
    }
    render(ms, false)
    if (!nightFrame) {
      nightFrame = document.createElement("canvas")
      nightFrame.width = c.width
      nightFrame.height = c.height
    }
    const layer = nightFrame.getContext("2d")
    layer.fillStyle = "#0f0c0e"
    layer.fillRect(0, 0, c.width, c.height)
    layer.drawImage(c, 0, 0)
    render(ms, true)
    ctx.save()
    ctx.resetTransform()
    ctx.globalAlpha = 1 - sunrise
    ctx.drawImage(nightFrame, 0, 0)
    ctx.restore()
  }
}
