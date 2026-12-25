import { fps, master, unit, topLine, bottomLine, zero, sizeRatio } from "./spec.js"
import { titles } from "./titles.js"
import { TAU, pi, e, mix, grad, glow, disk, local, zoom, ivory } from "./lib.js"

const { cos, sin } = Math
const center = master.center

// Travel on a single baseline. The word gains focus as its tracking closes.
// Retain the same master outlines, cap height and kerning on every hold.
function typeIn(g, paths, name, enter, leave = 0, tracking = true) {
  const { cx, boxes } = titles[name]
  const track = tracking ? 18 * (1 - enter) + 24 * leave : 0
  const dy = 62 * (1 - enter) - 34 * leave
  const focus = 1 - enter + leave
  local(g, e(enter, 0, 0.8) * (1 - e(leave, 0, 0.86)), () => {
    if (focus > 0.08) g.filter = "blur(" + 9 * focus ** 2 + "px)"
    g.fillStyle = ivory
    paths[name].forEach((path, j) => {
      const x = (boxes[j][0] + boxes[j][2]) / 2 - cx
      zoom(g, center + (track * x) / 585, master.baseline + dy, unit, () => {
        g.translate(-cx, 0)
        g.fill(path)
      })
    })
  })
}
function subtitle(g, label, copy, baseline, enter, leave = 0) {
  local(g, enter * (1 - leave), () => label(copy, center, baseline + 18 * (1 - enter) - 12 * leave, "center"))
}

// Count in the final glyph positions so the decimal and units stay anchored.
// Sample at 20 Hz on the 60 fps timeline. Sparser ticks at the end let the
// last few increments read clearly without flicker or overshoot.
const digits = "0123456789"
const glyphMid = (box) => (box[0] + box[2]) * 0.5
export function reading(t, start, value, precision) {
  const frame = Math.max(0, Math.floor((t - start) * fps + 0.5))
  const progress = Math.min(1, Math.floor(frame / 3) / 16)
  const n = 10 ** precision
  const end = Math.round(value * n)
  const count = Math.floor(end * (1 - (1 - progress) ** 2.32) + 1e-6)
  return (count / n).toFixed(precision)
}
function measure(g, paths, name, number, enter, leave) {
  const text = number.padStart(name.search(/[% ]/), " ")
  const { cx, boxes } = titles[name]
  const focus = 1 - enter + leave
  local(g, e(enter, 0, 0.8) * (1 - e(leave, 0, 0.86)), () => {
    if (focus > 0.08) g.filter = "blur(" + 9 * focus ** 2 + "px)"
    g.fillStyle = ivory
    zoom(g, center, master.baseline + 62 * (1 - enter) - 34 * leave, unit, () => {
      g.translate(-cx, 0)
      paths[name].forEach((path, j) => {
        if (j >= text.length || text[j] === name[j]) {
          g.fill(path)
          return
        }
        if (text[j] === " ") return
        const digit = Number(text[j]),
          box = titles[digits].boxes[digit]
        g.save()
        g.translate(glyphMid(boxes[j]), 0)
        // Wider zeros need a little bearing in the narrower five and nine slots.
        g.scale(Math.min(1, 569 / (box[2] - box[0])), 1)
        g.translate(-glyphMid(box), 0)
        g.fill(paths[digits][digit])
        g.restore()
      })
    })
  })
}
export function figures(g, t, paths, label, reduction, latency) {
  if (t < 9.46) {
    measure(g, paths, latency + " ms", reading(t, 7.3, latency, 2), e(t, 7.01, 7.58), e(t, 9.12, 9.51))
    subtitle(g, label, "Median HTML response", bottomLine, e(t, 7.21, 7.67), e(t, 9.05, 9.39))
  } else {
    measure(g, paths, reduction + "%", reading(t, 9.65, reduction, 1), e(t, 9.38, 9.91), e(t, 11.38, 11.88))
    subtitle(g, label, "Lower median latency vs. Next.js", bottomLine, e(t, 9.58, 10.05), e(t, 11.3, 11.68))
  }
}

// Three projected circular paths. The signs of the depth coordinates
// decide which portions pass behind the letters and which pass in front.
const pathsPerSecond = [1.54, 1.74, 1.65],
  phase = [5 / 24, 5 / 24, 17 / 24]
function orbit(g, t, front) {
  const write = e(t, 14.47, 15.22),
    close = e(t, 16.98, 17.5)
  const boost = 0.115 * (e(t, 15.09, 15.65) + e(t, 16.12, 16.66))
  const opacity = e(t, 14.46, 14.68) * (1 - e(t, 17.45, 17.58))
  if (opacity === 0) return
  const x = mix(960 + 34 * sizeRatio, center, close),
    y = mix(546, zero.y, close)
  const scale = 0.82 * sizeRatio
  zoom(g, x, y, 1, () => {
    if (!front) glow(g, 0, 0, 211, "#fc293a", 0.28 * opacity)
    const spheres = []
    pathsPerSecond.forEach((speed, j) => {
      const last = j === 0,
        tilt = pi / 2 + (TAU * j) / 3
      const retract = last ? 0 : e(t, 16.9 + 0.035 * j, 17.28 + 0.03 * j)
      const alpha = opacity * (1 - retract)
      local(g, alpha, () => {
        g.rotate(tilt)
        const rx = mix(228 * scale, zero.ry - 10.5, close)
        const ry = mix(93 * scale, zero.rx - 11.5, close)
        const head = ((phase[j] + (t - 14.48) * speed + boost + 1) % 1) * TAU
        const tail = head - TAU * write * (1 - retract)
        const start = front ? 0 : pi,
          end = start + pi
        g.beginPath()
        if (write === 1 && retract === 0) g.ellipse(0, 0, rx, ry, 0, start, end)
        else
          for (const off of [-TAU, 0]) {
            const a = Math.max(start + off, tail),
              b = Math.min(end + off, head)
            if (b <= a) continue
            g.moveTo(rx * cos(a), ry * sin(a))
            g.ellipse(0, 0, rx, ry, 0, a, b)
          }
        const band = grad(g, -110, 0, 110, 0, ["#ff4763", "#ffad8b", "#ff435c", "#ff946e", "#ff3557"])
        g.lineCap = "round"
        for (const [w, color, light] of [
          [8, "#ed1538", 0.13],
          [3.6, "#730516", 0.8],
          [1.8, band, front ? 0.97 : 0.66],
        ]) {
          local(g, light, () => {
            g.lineWidth = w
            g.strokeStyle = color
            g.stroke()
          })
        }
        if (last)
          local(g, e(close, 0.36, 1), () => {
            g.lineWidth = mix(2, 20.5, close)
            g.strokeStyle = ivory
            g.stroke()
          })
        const pulse = 1 - e(t, 17.1, 17.4)
        if (!pulse) return
        const reach = Math.min(0.83, head - tail)
        for (let k = 0; k < 20; k++) {
          const f = k / 20,
            a = head - reach * f,
            b = head - (reach * (k + 1)) / 20
          if (sin((a + b) * 0.5) > 0 !== front) continue
          local(g, pulse * (1 - f) ** 1.5, () => {
            g.beginPath()
            g.ellipse(0, 0, rx, ry, 0, b, a)
            g.lineWidth = 1.5 + 3 * (1 - f)
            g.strokeStyle = k < 6 ? "#fff1c6" : "#ff9751"
            g.stroke()
          })
        }
        const z = sin(head)
        if (z >= 0 !== front) return
        const u = rx * cos(head),
          v = ry * sin(head)
        spheres.push({
          x: u * cos(tilt) - v * sin(tilt),
          y: u * sin(tilt) + v * cos(tilt),
          z,
          alpha: alpha * pulse,
        })
      })
    })
    for (const p of spheres.sort((a, b) => a.z - b.z))
      local(g, p.alpha, () => {
        const r = 7.6 + 1.6 * p.z
        glow(g, p.x, p.y, r * 3.65, "#ff5531", 0.86)
        glow(g, p.x, p.y, r * 1.95, "#ffac4f", 0.88)
        const light = g.createRadialGradient(p.x - r * 0.25, p.y - r * 0.35, 0, p.x, p.y, r)
        light.addColorStop(0, "#ffffff")
        light.addColorStop(0.52, "#fff6d8")
        light.addColorStop(0.88, "#ffb366")
        light.addColorStop(1, "#ff6735")
        disk(g, p.x, p.y, r, light)
      })
  })
}
export function framework(g, t, paths, label) {
  if (t < 17.58) {
    orbit(g, t, false)
    typeIn(g, paths, "React", e(t, 14.63, 15.28), e(t, 16.76, 17.19))
    subtitle(g, label, "Build with", topLine, e(t, 14.87, 15.34), e(t, 16.66, 17.01))
    orbit(g, t, true)
  }
  if (t < 17.35) return
  const spread = e(t, 17.5, 17.99)
  const exit = e(t, 19.45, 19.85)
  const { cx } = titles["0 B"]
  const x = mix(center, zero.x, spread)
  local(g, 1 - exit, () => {
    g.fillStyle = ivory
    local(g, e(t, 17.34, 17.48), () => {
      zoom(g, x - zero.x + center, master.baseline - 26 * exit, unit, () => {
        g.translate(-cx, 0)
        g.fill(paths["0 B"][0])
      })
    })
    const unitIn = e(t, 17.57, 17.98)
    local(g, unitIn, () => {
      if (unitIn < 0.95) g.filter = "blur(" + 6 * (1 - unitIn) ** 2 + "px)"
      zoom(g, center + 64 * (1 - spread), master.baseline + 22 * (1 - unitIn) - 26 * exit, unit, () => {
        g.translate(-cx, 0)
        g.fill(paths["0 B"][1])
      })
    })
    subtitle(g, label, "JavaScript for a native form", bottomLine, e(t, 17.66, 18.1), exit)
  })
}
export function one(g, t, paths, label) {
  typeIn(g, paths, "One", e(t, 23.84, 24.41))
  subtitle(g, label, "standalone executable", bottomLine, e(t, 24.17, 24.62))
}
