// Reframed from Vessel's examples/docs/lib/river.js. Drawing in the
// film camera lets the full valley extend to both edges of the screen.
import { surface, local, grad as ramp, e, mix, disk, glow as halo } from "./lib.js"
const plate = surface(1920, 1080)
function createScene(ctx) {
  const { sin, cos, PI } = Math
  const light = false,
    dark = "#0f0c0e",
    ground = ctx,
    scene = 1740
  // Terraces pick up warm horizon light, then deepen toward the viewer.
  function dawn(t) {
    const u = Math.min(1, t)
    return (
      "rgb(" +
      Math.round(255 - 122 * u) +
      "," +
      Math.round(122 - 101 * u) +
      "," +
      Math.round(91 - 25 * u) +
      ")"
    )
  }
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
  // The same spline feeds water, banks and reflected light, beyond the frame.
  const length = 1.55
  let travel = 0,
    tilt = 0,
    dusk = 0,
    drift = 0,
    scaleY = 1,
    pulse = 0
  function channel(t, phase) {
    const swing = sin(9 * t - phase),
      small = sin(14 * t - 2 * phase + 0.3)
    const width = 148 * t ** 1.63 + 23 * t * cos(11 * t)
    const mid =
      1027 +
      211 * t ** 1.63 * sin(6.7 * t + 0.1 + 0.18 * sin(phase)) +
      16 * t * sin(11 * t) +
      t * (9 * swing + 4 * small) +
      17 * sin((PI * t) / 0.47) * Math.exp(-t * 1.35) -
      14 * sin(16 * t) * Math.exp(-t * 2.7)
    const widening = travel * ease(0.48, 1.42, t)
    const lower = 1027 + 166 * sin(7.5 * t - 6.43 + 0.085 * sin(phase)) + 15 * sin(12 * t - phase)
    return {
      x: mix(mid, lower, travel * ease(0.59, 0.98, t)),
      y: 431 + 456 * t ** 1.23,
      w: (width + 10 * t) * (1 + 0.123 * cos(9 * t - phase - 0.7)) + 400 * widening,
    }
  }
  const shelves = Array.from({ length: 88 }, (_, i) => {
    const f = Math.min(1, i / 47),
      t = (308 / 456) ** (1 / 1.23) * (i / 47) ** (1.5 / 1.23)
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

  function drawBanks(phase) {
    const g = ground
    sunrise(g, phase)
    const bed = []
    for (const { f, t, sides, ink } of shelves) {
      const ch = channel(t, phase),
        front = 9 * t - phase,
        spread = ch.w + 1 + 6 * t

      const lightFall = 1 - 0.78 * ease(0.37, 1.17, t) * travel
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
          x =
            1027 +
            side * distance +
            shift * Math.exp(-distance / Math.max(365, Math.abs(shift) * 1.6)) +
            12 * (1 - atten) * sway
          g.lineTo(x, y)
          y =
            ch.y -
            elevation * (1 - 0.78 * tilt * (1 - drift)) +
            (1 - atten) * (side * 12 * sway + 6 * sin(2 * front + delay * 1.6)) -
            12 * Math.sin(delay) * (0.5 + 0.5 * cos(front + 0.4)) * atten
          g.lineTo(x, y)
          p.x = x
          p.y = y
          if (x > scene + 16 || x < 436) break
        }
        g.globalAlpha = light ? 0.92 : 0.73
        g.fillStyle = light ? dawn(f) : ink
        g.lineTo(x, 1180)
        g.lineTo(x0, 1180)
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
        g.globalAlpha = (0.66 + 0.11 * sin(front * 2)) * lightFall
        g.stroke()
        for (let p of pts) {
          if (p.x == null || p.x > scene + 16 || p.x < 436) break
          if (p.strut) {
            g.fillStyle = "#ff2549"
            g.globalAlpha = 0.38 * lightFall
            g.fillRect(p.x, p.y, 0.65, 13)
          }
          if (p.light) {
            const shimmer = 0.5 + 0.5 * cos(2 * front + p.delay + 7 * p.light)
            g.fillStyle = light ? "#ffebc5" : "#ffc49f"
            g.globalAlpha = (0.14 + 0.74 * shimmer ** 3) * lightFall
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
    const water = g.createLinearGradient(0, 431, 0, 1180)
    for (let [a, c] of light
      ? [
          [0, "#ffdb68"],
          [0.11, "#ff6441"],
          [0.46, "#e32540"],
          [1, "#9b0647"],
        ]
      : [
          [0, "#ffb576"],
          [0.052, "#eb2740"],
          [0.19, "#a20827"],
          [0.39, "#690b28"],
          [0.61, "#3e061b"],
          [0.88, "#4a081b"],
          [1, "#410a14"],
        ])
      water.addColorStop(a, c)
    g.fillStyle = water
    g.globalAlpha = 1
    g.fill()
    g.strokeStyle = "#ff7276"
    g.globalAlpha = 0.47
    g.lineWidth = 0.8
    g.stroke()
    g.globalAlpha = 1
  }
  const stars = Array.from({ length: 930 }, () => ({
    x: 520 + 930 * r(),
    y: 443 * r(),
    radius: 0.22 + 0.96 * r() ** 3,
    alpha: r() ** 2 * 0.72,
    offset: tau * r(),
  }))
  function sunrise(g, phase) {
    g.save()
    g.fillStyle = dark
    g.fillRect(-70, -440, scene + 240, 1800)
    // The full sky is lit from the horizon. Its radius and exposure fall as
    // the sun sets. No overlay or crop between the upper sky and the hills.
    const skyLight = (cx, cy, w, h, skew, stops, alpha = 1) => {
      g.save()
      g.translate(cx, cy)
      g.transform(w, skew, 0, h, 0, 0)
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1)
      for (const [a, c] of stops) grad.addColorStop(a, c)
      g.globalAlpha = alpha
      g.fillStyle = grad
      g.fillRect(-1, -1, 2, 2)
      g.restore()
    }
    skyLight(
      1027,
      432,
      710,
      468,
      -111,
      [
        [0, "#ffe0a2"],
        [0.065, "#ff9770"],
        [0.16, "#fc4947"],
        [0.32, "#d31731"],
        [0.55, "#860523"],
        [0.78, "#360d1c"],
        [1, dark],
      ],
      1 - tilt,
    )
    skyLight(
      1450,
      50,
      640,
      365,
      0,
      [
        [0, "#a21030b5"],
        [0.54, "#8e061f50"],
        [1, "#75001b00"],
      ],
      1 - tilt,
    )
    skyLight(
      1027,
      431,
      700,
      390,
      -18,
      [
        [0, "#750a21"],
        [0.29, "#55081e"],
        [0.57, "#35091c"],
        [0.87, "#170b13"],
        [1, dark],
      ],
      tilt,
    )
    skyLight(
      1027,
      431 + 17 * dusk,
      545,
      137 - 51 * dusk,
      -13,
      [
        [0, "#ffd080"],
        [0.093, "#ff7052"],
        [0.24, "#fc3440dd"],
        [0.49, "#d514339d"],
        [0.79, "#95072240"],
        [1, "#92042000"],
      ],
      tilt * (1 - 0.37 * dusk),
    )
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
    if (solar) {
      const [x, y, r] = solar
      // Occlude the disc at the river's head, keeping its light on the water.
      ctx.save()
      ctx.beginPath()
      ctx.rect(-100, -600, 2300, 1031)
      ctx.clip()
      ctx.translate(x, y)
      ctx.scale(1, 1 / scaleY)
      disk(ctx, 0, 0, r, ramp(ctx, 0, -r, 0, r, ["#ffce94", "#fff5c3", "#ff8651"]))
      ctx.restore()
    }
  }
  let solar = null
  return (ms, sun, view) => {
    travel = view.drift
    tilt = view.tilt
    dusk = view.sunset
    scaleY = view.depth
    pulse = view.progress
    drift = e(pulse, 0.03, 0.56)
    solar = sun
    const s = ms * 0.001,
      phase = ((s - 5.6) * tau) / 6.4
    drawBanks(phase)

    // Sample the common spine once for every depth, then offset individual filaments.
    const spine = Array.from({ length: 281 }, (_, i) => channel(i / 168, phase))
    const point = (t, j) => {
      const i = Math.min(279, Math.floor(t * 168)),
        f = t * 168 - i,
        a = spine[i],
        z = spine[i + 1],
        w = mix(a.w, z.w, f)
      return [
        mix(a.x, z.x, f) + w * (j + 0.092 * (1 - j * j) * sin(11 * t + 2 * j - phase)),
        mix(a.y, z.y, f),
      ]
    }
    ctx.globalCompositeOperation = light ? "source-over" : "lighter"
    for (const { j, ink, w, alpha, glints } of threads) {
      ctx.beginPath()
      for (let p = 0; p <= 156; p++) {
        const [x, y] = point(p / 96, j)
        if (!p) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      }
      ctx.globalAlpha = alpha * (light ? 0.78 : 0.38)
      ctx.lineWidth = w
      ctx.strokeStyle = light ? (j > 0.5 ? "#b5043e" : j < -0.24 ? "#ffbb5c" : "#ff6247") : ink
      ctx.stroke()
      ctx.fillStyle = ctx.strokeStyle = light ? "#fffab9" : "#ffbd90"
      for (const g of glints) {
        const t = (g.u * length + 10 * length + ((s - 2) / 6.4) * (g.v > 0.187 ? 2 : 1)) % length
        const [x, y] = point(t, j)
        const off = g.z * t ** 0.6 * (1 - 0.8 * travel * ease(0.5, 0.91, t))
        ctx.globalAlpha =
          g.a * (0.78 + 0.22 * sin(t * 24 + phase * 2)) * ease(0, 0.085, t) * (1 - 0.68 * ease(0.57, 1.14, t))
        ctx.beginPath()
        if (g.l) {
          const [xx, yy] = point(Math.min(t + g.l / 1100, length), j)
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
    glow(1027, 431, 162, 20, "#ff8b38", "#ff4c16", 0.46 + 0.05 * cos(phase))
    glow(1027, 431, 49, 3, "#ffedab", "#ff7234", 0.89)
    ctx.globalCompositeOperation = "source-over"
    ctx.globalAlpha = 1
    return point
  }
}
const camera = plate.getContext("2d")
const valley = createScene(camera)
export function landscape(g, time, view) {
  const { height, x = 960, zoom, amount, light, depth, progress, tilt } = view
  camera.save()
  camera.clearRect(0, 0, 1920, 1080)
  camera.translate(x, height)
  camera.scale(zoom, zoom * depth)
  camera.translate(-1027, -431)
  const sun = [1027 + (light[0] - x) / zoom, 431 + (light[1] - height) / zoom / depth, light[2] / zoom]
  const spine = valley(time * 1000, sun, view)
  camera.restore()
  const project = (u, j) => {
    const [px, py] = spine(u, j)
    return [x + zoom * (px - 1027), height + zoom * depth * (py - 431)]
  }
  const v = 1.52 * progress
  // Sunset glints stretch into long threads. Each crosses the lower frame
  // on its own streamline, following the bend and fanning out with the banks.
  local(camera, e(progress, 0, 0.12) * (1 - e(progress, 0.77, 1)), () => {
    camera.globalCompositeOperation = "lighter"
    const from = Math.max(0, v - 0.38)
    for (let i = 0; i < 78; i++) {
      const j = (i / 78 - 0.5) * 1.94
      const to = v * (1 - 0.086 * j * j) + 0.034 * Math.sin(i * 9.377) * e(progress, 0.01, 0.3)
      const line = new Path2D()
      for (let k = 0; k <= 54; k++) {
        const u = mix(from, to, k / 54)
        line.lineTo(...project(u, j))
      }
      const [a, b] = project(from, j),
        [c, d] = project(to, j)
      camera.lineWidth = i % 8 ? 1.67 : 2.55
      camera.strokeStyle = ramp(camera, a, b, c, d, [
        [0, "#f3203800"],
        [0.56, "#ff314c77"],
        [0.86, i % 8 ? "#fb4223ba" : "#ffd787df"],
        [1, "#ff763600"],
      ])
      camera.stroke(line)
    }
    for (let i = -6; i <= 6; i++) {
      const [cx, cy] = project(v * (0.88 - i * i * 0.0014), i / 7)
      halo(camera, cx, cy, 78 + 125 * progress, "#ff622a", 0.109)
    }
  })
  local(g, amount * (1 - 0.69 * e(progress, 0.43, 0.91)), () => g.drawImage(plate, 0, 0))
}
