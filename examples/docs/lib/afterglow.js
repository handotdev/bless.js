// Cache the terrain at the backing resolution. Only the river and dawn light change.
const { sin, cos, PI } = Math
export function landscape(g, width, height, sunrise = false) {
  const w = (480 * width) / height
  const sky = document.createElement("canvas").getContext("2d")
  sky.canvas.width = width
  sky.canvas.height = height
  sky.setTransform(width / w, 0, 0, height / 480, 0, 0)
  g.setTransform(width / w, 0, 0, height / 480, 0, 0)
  const center = (t) => 86 * t * Math.sin(6.6 * t - 1.05)
  const depth = (t) => 163 * t ** 1.65
  const widthAt = (t) => 14 + 311 * t * t
  function generator(seed) {
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  }
  function sun(ctx, drop) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(-62, -62, 124, 62)
    ctx.clip()
    ctx.translate(0, drop)
    ctx.beginPath()
    ctx.arc(0, 5, 60, Math.PI, 2 * Math.PI)
    const gold = ctx.createLinearGradient(0, -55, 0, 0)
    gold.addColorStop(0, "#ffdb98")
    gold.addColorStop(1, "#fffedb")
    ctx.fillStyle = gold
    ctx.fill()
    ctx.restore()
  }
  function paintSky(w) {
    const g = sky,
      rand = generator(1238),
      edge = w / 2 + 20
    const box = (x, y, b, h, col) => {
      g.fillStyle = col
      g.fillRect(x, y, b, h)
    }
    function glow(x, y, rx, ry, ...colors) {
      g.save()
      g.translate(x, y)
      g.scale(rx, ry)
      const light = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      colors.forEach((c, j) => light.addColorStop(j / (colors.length - 1), c))
      box(-1, -1, 2, 2, light)
      g.restore()
    }
    g.save()
    g.translate(w / 2, 307)
    glow(
      0,
      0,
      Math.max(1080, edge * 1.14),
      299,
      "#fff3b7",
      "#ff9055",
      "#ed2b3f",
      "#9a0a25",
      "#460c1d",
      "#220f15",
      "#0f0c0e00",
    )
    glow(0, 0, 289, 84, "#fff9cc", "#ffdb7572", "#f8643700")
    for (let j = 0; j < 960; j++) {
      const a = rand() * 6.283,
        r = rand() ** 0.65,
        l = rand() ** 3 * 1.35 + 0.3
      g.globalAlpha = (0.15 + rand() * 0.65) * (1 - r)
      box(890 * cos(a) * r, -123 + 164 * sin(a) * r, l, l, "#ffb48f")
    }
    g.globalAlpha = 1
    if (!sunrise) sun(g, 0)
    const lake = g.createLinearGradient(0, 0, 0, 192)
    ;["#ff925f", "#b61631", "#510e21", "#260e19", "#150c11", "#0f0c0e"].forEach((col, j) =>
      lake.addColorStop(j / 5, col),
    )
    box(-edge, 0, w + 40, 192, lake)
    glow(0, 1, 410, 58, "#fff8c0", "#ff933748", "#ff6f5900")
    for (let j = 0; j < 1450; j++) {
      const t = rand(),
        dx = (rand() + rand() - 1) * (193 + 520 * t)
      g.globalAlpha = (1 - t) * rand() * 0.68
      box(
        dx,
        1 + t * t * 166,
        rand() * (3 + 43 * t),
        0.42 + rand() * 0.8,
        Math.abs(dx) < 37 + 77 * t ? "#fff5b4" : "#ff9b90",
      )
    }
    g.globalAlpha = 1
    for (const side of [-1, 1]) {
      g.save()
      g.scale(side, 1)
      for (let j = 0; j <= 56; j++) {
        const t = j / 56,
          level = depth(t),
          x0 = 12 + 162 * t * t + side * center(t)
        g.beginPath()
        g.moveTo(x0, level)
        for (let x = x0; x <= edge; x += 13) {
          const u = (x - x0) / Math.max(754, edge * 0.86)
          const y =
            level -
            u ** 1.28 *
              (133 + 233 * t + 42 * sin(6 * u + 3 * t + side) + 18 * cos(15 * u + 3 * t) + 17 * side)
          g.lineTo(x, y)
          g.lineTo(x + 13, y)
        }
        g.lineWidth = 0.85
        g.strokeStyle = "rgba(255,73,91," + (0.87 - t * 0.72) + ")"
        g.stroke()
        g.lineTo(edge + 14, level + 1)
        g.closePath()
        g.fillStyle = "rgb(" + (83 - 66 * t) + ",9," + (31 - 14 * t) + ")"
        g.fill()
        g.globalAlpha = Math.max(0, 1 - t) * 0.32
        box(x0, level, edge - x0, 1, "#ff8152")
        g.globalAlpha = 1
      }
      g.restore()
    }
    glow(0, 0, 164, 21, "#ffffe8", "#ffd9809c", "#ff8a4c00")
    g.restore()
  }
  const rand = generator(8071)
  const threads = Array.from({ length: 92 }, (_, i) => ({
    u: i / 91 - 0.5,
    alpha: 0.16 + rand() * 0.36,
    speed: 0.085 + 0.065 * rand(),
    phase: rand(),
  }))
  function drawRiver(time, reach) {
    g.save()
    g.translate(w / 2, 307)
    g.globalCompositeOperation = "lighter"
    g.lineCap = "round"
    const x = (t, u) =>
      center(t) + widthAt(t) * (u + 0.035 * sin(11 * t - time * 1.35 + u * 5) * sin(t * PI) * cos(u * PI))
    for (const { u, alpha, speed, phase } of threads) {
      g.beginPath()
      for (let j = 0; j <= 96; j++) {
        const t = (reach * j) / 96
        g.lineTo(x(t, u), depth(t))
      }
      g.lineWidth = 0.9
      g.globalAlpha = alpha
      g.strokeStyle = "#ff3446"
      g.stroke()
      // Highlights travel from the horizon toward the setup block, with tails upstream.
      for (let n = 0; n < 3; n++) {
        const t = (phase + n / 3 + time * speed) % 1
        if (t > reach) continue
        const tail = Math.max(0, t - (n === 0 ? 0.032 : 0.006))
        g.beginPath()
        for (let j = 0; j <= 4; j++) {
          const q = t + ((tail - t) * j) / 4
          g.lineTo(x(q, u), depth(q))
        }
        g.globalAlpha = (0.25 + alpha) * Math.sin(t * PI) ** 0.65
        g.strokeStyle = n === 0 ? "#ff957a" : "#ffe1b4"
        g.lineWidth = 0.6 + t * 1.22
        g.stroke()
      }
    }
    const halo = g.createRadialGradient(0, 0, 0, 0, 0, 39)
    halo.addColorStop(0, "#ffb980")
    halo.addColorStop(1, "#ff510000")
    g.scale(1.7, 0.45)
    g.globalAlpha = 0.6 + 0.16 * sin(1.45 * time)
    g.fillStyle = halo
    g.fillRect(-40, -40, 80, 80)
    g.restore()
  }

  const ease = (t) => {
    const x = Math.min(1, Math.max(0, t))
    return x * x * x * (10 + x * (6 * x - 15))
  }
  paintSky(w)
  return (ms) => {
    const seconds = ms / 1000
    const light = sunrise ? ease(seconds / 4.65) : 1
    const flow = sunrise ? ease((seconds - 1.15) / 3.65) : 1
    g.clearRect(0, 0, w, 480)
    g.drawImage(sky.canvas, 0, 0, w, 480)
    if (sunrise) {
      // The disc clears the horizon before the reflected light reaches the near bank.
      g.save()
      g.translate(w / 2, 307)
      sun(g, 56 * (1 - ease((seconds - 0.32) / 3.9)))
      g.restore()
    }
    if (flow > 0) drawRiver(seconds, flow)
    if (light < 1) {
      g.save()
      g.translate(w / 2, 307)
      g.scale(1, 0.39)
      const shadow = g.createRadialGradient(0, 0, 0, 0, 0, 360 + light * 950)
      shadow.addColorStop(0, "rgba(15,12,14," + 0.78 * (1 - ease(seconds / 2.65)) + ")")
      shadow.addColorStop(0.48, "rgba(15,12,14," + 0.96 * (1 - light) + ")")
      shadow.addColorStop(1, "rgba(15,12,14," + (1 - light) + ")")
      g.fillStyle = shadow
      g.fillRect(-w / 2, -800, w, 1280)
      g.restore()
    }
  }
}
