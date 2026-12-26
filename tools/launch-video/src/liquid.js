import { leftO, rightO, sizeRatio } from "./spec.js"
import { e, sat, surface, local, mix } from "./lib.js"
const W = 1040,
  H = 760,
  M = W * H
const cv = surface(W, H),
  ctx = cv.getContext("2d")
const image = ctx.createImageData(W, H),
  field = new Float32Array(M)
const { min, max, sin, cos, sqrt, PI, exp, abs } = Math
// A common surface for the two drops and their satellites. The smooth
// maximum leaves a narrow bridge of liquid as a bead pulls away.
function pour(j, b, k) {
  const a = field[j],
    r = max(0, k - abs(a - b))
  field[j] = max(a, b) + (r * r) / (4 * k)
}
function pearl(x, y, r) {
  const d = r + 18,
    k = min(460, 2.4 * r * r)
  for (let row = max(0, Math.floor(y - d)); row < min(y + d, H); row++) {
    const h = r * r - (row - y) * (row - y)
    for (let col = max(0, Math.floor(x - d)); col < min(x + d, W); col++) {
      pour(row * W + col, h - (col - x) * (col - x), k)
    }
  }
}
// Equal masses on either side of the midpoint. Integrating their half-distance
// applies equal and opposite contact forces. A second spring tracks deformation,
// lagging the impact to carry a small wave through the two rims. Precompute at
// 480 Hz for identical results when scrubbing, sampling the shutter or playing.
const step = 1 / 480
const frames = []
let hit = 0
{
  // Compress from a shared resting surface, including during recoil.
  const home = leftO.rx * 0.98
  const yieldDistance = home - 4.85
  let x = home,
    v = 0,
    squash = 0,
    rate = 0
  for (let i = 0; i < 3 / step; i++) {
    const t = 19.85 + i * step
    const overlap = max(0, yieldDistance - x)
    const draw = e(t, 21.46, 21.77)
    if (!hit && t > 21.5 && overlap > 0) hit = t
    const approach = -160 * e(t, 19.97, 20.13) * (1 - e(t, 20.38, 20.48))
    const support = e(t, 20.38, 20.48) * (23 * (home - x) - 6 * v)
    const contact = overlap > 0 ? 67 * overlap - v : 0
    // The first pulse rebounds. On the second, surface tension wins.
    const accel = hit ? -110 * x - 18 * v : approach + support + contact - 264 * draw
    frames.push({ x: max(0, x), squash })
    rate += step * (920 * (min(overlap, 8) - squash) - 29 * rate)
    squash += step * rate
    v += step * accel
    x += step * v
  }
}
export function collision(at) {
  const frame = max(0, (at - 19.85) / step),
    i = Math.floor(frame)
  const lerp = (key) => mix(frames[i][key], frames[i + 1][key], frame - i)
  const dx = lerp("x")
  const join = e(at, hit - 0.045, hit + 0.49)
  const midX = mix((leftO.x + rightO.x) * 0.5 - 2, 960, join)
  const midY = mix(leftO.y, 540, join) - 10 * sin(PI * join)
  const squeeze = (lerp("squash") / leftO.rx) * (1 - e(at, hit, hit + 0.29))
  const angle = -0.23 * e(at, 21.62, hit + 0.085) * (1 - e(at, hit + 0.085, hit + 0.42))
  const r = (leftO.rx * (1 + 0.18 * join)) / sizeRatio
  const sections = [-1, 1].map((side) => ({
    x: (side * dx * cos(angle)) / sizeRatio,
    y: (side * dx * sin(angle)) / sizeRatio,
  }))
  return {
    midX,
    midY,
    drops: { r, angle, sections, midX: 0, midY: 0, squeeze, tilt: 1 - 0.23 * sin(PI * join) },
  }
}
// A drop is a filled surface of revolution. The cross-section at each height
// is a disc. A round belly meets the taper with a horizontal radius tangent.
// As the drops merge the tips relax and the two surfaces round into one bead.
function drop(t, index, P, x, y) {
  const r = P.r
  const c = cos(P.angle),
    s = sin(P.angle)
  const width = 1 - 0.74 * P.squeeze
  const height = P.tilt / width
  const spanX = width * (1 + 0.035 * (1 - e(t, 21.74, 22.16)))
  const phase = 3.55 * (t - 4) + 2.63 * index
  const point = 1 - e(t, 21.74, 22.16)
  const motion = (0.35 + 0.65 * e(t, 20.25, 20.6)) * point
  const tip = 1.285 + 0.031 * sin(phase) + 0.036 * sin(phase * 1.71) * motion
  const span = r * 1.86 + 20
  for (let row = Math.floor(y - span); row < y + span; row++) {
    const dy = row - y
    for (let col = Math.floor(x - span); col < x + span; col++) {
      const dx = col - x
      const v = (c * dy - s * dx) / (r * height)
      if (v < -1.6 || v > 1.1) continue
      const q = max(0, -v / tip)
      const profile = 1 - q * q * (1.55 - 0.55 * q)
      const upper = profile * abs(profile) + 0.116 * q ** 6 * (1 - q)
      const round = 1 - v * v
      const area = v < 0 ? mix(round, upper, point) : round
      if (area < -0.11) continue
      const lean =
        (motion * (0.047 * sin(phase + 0.2) + 0.024 * sin(2.4 * phase)) + 0.059 * (index ? 1 : -1) * point) *
        q *
        q
      const u = (c * dx + s * dy) / (r * spanX) - lean
      const ripple =
        motion *
        (0.012 * sin(3.1 * v + 0.91 * phase) +
          0.006 * sin(6.7 * v - phase) +
          0.007 * cos(5.1 * u + phase * 0.93))
      const h = r * r * (area * (1 + ripple) - u * u)
      if (h > -5350) pour(row * W + col, h, 4240 + 970 * (1 - point))
    }
  }
}
// The smaller droplets return to the rims just before impact.
const spills = [
  [20.48, 21.52, 0, 0, -1.69, -1.9, 10, -102, 12.4],
  [20.56, 21.43, 0, 0, -1.46, -1.67, 3, -91, 5.5],
  [20.46, 21.83, 1, 1, 2.24, 1.13, 16, 106, 13.2],
  [20.69, 21.74, 1, 1, 1.87, 1.27, 21, 136, 5.6],
  [21.02, 22.1, 1, 1, -1.66, -1.23, 10, -99, 9.4],
  [21.46, 22.31, 0, 0, 1.9, 2.8, -110, 89, 9.3],
  [21.63, 22.38, 1, 1, -1.69, -1.34, 87, -104, 10.8],
  [21.69, 22.4, 1, 1, -1.67, -1.45, 105, -122, 5.1],
]
function shade(t) {
  const b = image.data
  b.fill(0)
  const theta = 0.19 * sin((t - 4) * 3) - 0.22,
    lx = cos(theta),
    ly = sin(theta)
  for (let i = W + 1; i < M - W - 1; i++) {
    const h = field[i]
    if (h < -52) continue
    const dx = (field[i - 1] - field[i + 1]) * 0.25,
      dy = (field[i - W] - field[i + W]) * 0.25
    const z = sqrt(max(h, 0)),
      m = 1 / sqrt(dx * dx + dy * dy + z * z + 0.0001)
    const nx = (dx * lx + dy * ly) * m,
      ny = (dy * lx - dx * ly) * m,
      nz = z * m
    const rx = 2 * nx * nz,
      ry = 2 * ny * nz,
      rz = 2 * nz * nz - 1
    const face = sat((rz + 0.43) * 6),
      key = rx + 0.38 * ry
    const a = sat((0.162 - abs(key + 0.58)) * 19) * sat((0.52 - abs(ry + 0.4)) * 13) * face
    const b1 = sat((0.035 - abs(key + 0.81)) * 43) * sat((0.54 - abs(ry + 0.51)) * 13) * face
    const c =
      sat((0.081 - abs(ry - 0.24 * rx + 0.41)) * 17) *
      sat((0.64 - abs(rx - 0.49)) * 14) *
      sat((-rz - 0.38) * 8)
    const f = sat((0.094 - abs(rx - 0.82)) * 17) * sat((0.49 - abs(ry - 0.12)) * 15) * face
    const light = a * 0.83 + b1 * 0.65 + c * 0.91 + f * 0.42
    const soft = exp(-((key + 0.52) ** 2 * 8 + (ry + 0.39) ** 2 * 3 + (rz - 0.28) ** 2 * 2))
    const v = nz - 0.5 - 0.22 * nx + 0.096 * sin(3 * ny)
    const hot = exp(-v * v * 23) * sat(ny + 0.42)
    const star = exp(-v * v * 540) * sat(ny + 0.45)
    const fresnel = (1 - nz) ** 3,
      red = sat(0.65 + 0.46 * ny + 0.19 * nx - 0.23 * nz)
    const j = i * 4
    b[j] = 85 + red * 180 + soft * 143 + hot * 190 + light * 220 + fresnel * 210
    b[j + 1] = 1 + red * 5 + soft * 31 + hot * 30 + star * 88 + light * 262 + fresnel * 138
    b[j + 2] = 20 + red * 16 + soft * 46 + hot * 8 + star * 27 + light * 221 + fresnel * 97
    b[j + 3] = 255 * sat(0.5 + h / (2 * sqrt(dx * dx + dy * dy + 0.01)))
  }
  ctx.putImageData(image, 0, 0)
}
export function liquid(g, t, P, alpha) {
  if (alpha <= 0) return
  field.fill(-1e5)
  const x0 = Math.round(P.midX - W / 2),
    y0 = Math.round(P.midY - H / 2)
  const centers = P.sections.map((p) => [p.x - x0, p.y - y0])
  for (let i = 0; i < 2; i++) drop(t, i, P, ...centers[i])
  for (const [a, b, i, j, start, end, x, y, size] of spills) {
    if (t <= a || t >= b) continue
    const u = (t - a) / (b - a),
      q = u * (1 - u) * 4,
      angle = mix(start, end, u)
    const rx = P.r * 0.826 * cos(angle),
      ry = P.r * 0.826 * sin(angle) * P.tilt
    const cx = mix(centers[i][0], centers[j][0], u) + rx * cos(P.angle) - ry * sin(P.angle)
    const cy = mix(centers[i][1], centers[j][1], u) + ry * cos(P.angle) + rx * sin(P.angle)
    pearl(cx + x * q, cy + y * q, size * (0.85 + 0.15 * q))
  }
  shade(t)
  local(g, alpha, () => {
    g.drawImage(cv, x0, y0)
  })
}
