import { e, sat, local, mix, surface, TAU, rng, glow } from "./lib.js"

// A sheet of liquid travelling toward the lens. Rim and aperture have
// separate pressure waves. The highlights follow the height field normals.
const { sqrt, cos, sin, abs, min, max, exp, atan2, PI } = Math
const W = 1936,
  H = 1096,
  canvas = surface(W, H),
  ctx = canvas.getContext("2d")
const img = ctx.createImageData(W, H),
  field = new Float32Array(W * H)
const N = 2048
const row = () => new Float32Array(N + 1)
const outer = row(),
  inner = row(),
  ripple = row(),
  ripple2 = row(),
  curvature = row()
const random = rng(411)
const jets = [
  [-2.94, 0.39, 0.066],
  [-2.63, 0.18, 0.11],
  [-1.92, 0.34, 0.12],
  [-1.69, 0.15, 0.046],
  [-1.12, 0.66, 0.054],
  [-0.81, 0.16, 0.15],
  [-0.5, 0.51, 0.079],
  [-0.16, 0.35, 0.046],
  [0.62, 0.22, 0.077],
  [0.99, 0.43, 0.09],
  [1.68, 0.37, 0.056],
  [2.25, 0.25, 0.16],
  [2.66, 0.58, 0.066],
].map(([a, h, w]) => ({
  a,
  h,
  w,
  delay: random() * 0.16,
  drops: Array.from({ length: 5 }, (_, i) => ({
    offset: (random() - 0.5) * 0.24,
    size: i === 0 ? 0.049 : 0.006 + 0.021 * random() ** 3,
    v: 0.52 + 0.76 * random(),
    lag: random() * 0.11,
  })),
}))

function bead(x, y, r, stretch, angle) {
  const c = cos(angle),
    s = sin(angle),
    bound = r * stretch + 4,
    k = 2.3 * r * r
  const x0 = max(1, Math.floor(x - bound)),
    x1 = min(W - 1, x + bound)
  const y0 = max(1, Math.floor(y - bound)),
    y1 = min(H - 1, y + bound)
  for (let iy = y0; iy < y1; iy++) {
    const dy = iy - y
    for (let ix = x0; ix < x1; ix++) {
      const dx = ix - x,
        u = (c * dx + s * dy) / stretch,
        v = c * dy - s * dx
      const f = r * r - u * u - v * v,
        j = iy * W + ix,
        old = field[j]
      const q = max(0, k - abs(old - f))
      field[j] = max(f, old) + (q * q) / (4 * k)
    }
  }
}
function radii(t, r, h, spin) {
  const q = e(t, 22.26, 22.67),
    inflate = e(t, 22.29, 22.59)
  for (let i = 0; i <= N; i++) {
    const a = TAU * (i / N - 0.5),
      u = a - spin
    let reach =
      1 +
      q *
        (0.12 * sin(2 * u + 0.4) +
          0.115 * sin(3 * u - 1.42) +
          0.074 * cos(5 * u + 0.26) +
          0.05 * sin(8 * u - 1.11) +
          0.017 * cos(11 * u + 1.6))
    for (const j of jets) {
      const d = (1 - cos(u - j.a)) / (j.w * j.w * 1.72)
      reach += 0.61 * j.h * exp(-d) * e(t, 22.27 + j.delay, 22.55 + j.delay)
    }
    outer[i] = r * reach
    inner[i] =
      h *
      (1 + 0.138 * sin(2 * u - 1.6) + 0.06 * cos(3 * u + 1.3) + 0.042 * sin(6 * u) + 0.014 * cos(9 * u + 1))
    ripple[i] = q * (0.046 * sin(3 * u + 0.86) + 0.038 * sin(6 * u - 1.24) + 0.011 * sin(13 * u + 0.34))
    ripple2[i] = q * (0.039 * cos(4 * u - 0.4) + 0.014 * sin(9 * u - 0.45))
    curvature[i] = 0.97 + 0.19 * inflate * sin(5 * u + 0.6) + 0.13 * inflate * cos(8 * u)
  }
}
function pour(t, r, h, cx, cy, spin) {
  field.fill(-1e6)
  radii(t, r, h, spin)
  const q = e(t, 22.28, 22.64),
    open = e(t, 22.6, 22.93)
  const u = 1 / r
  const extent = r * 1.98 + 16
  const left = max(1, Math.floor(cx - extent)),
    top = max(1, Math.floor(cy - extent))
  const right = min(W - 1, cx + extent),
    bottom = min(H - 1, cy + extent)
  const phase = spin * 4.8
  // The thinning central membrane feeds a thicker rolled rim.
  for (let y = top; y < bottom; y++) {
    const dy = y - cy
    for (let x = left; x < right; x++) {
      const dx = x - cx,
        dist = sqrt(dx * dx + dy * dy)
      const d = dist * u,
        twist = q * 0.52 * (d - 0.84)
      const a = (((atan2(dy, dx) + twist) / TAU + 1.5) % 1) * N,
        i = min(N - 1, a | 0),
        f = a - i
      const rim = mix(outer[i], outer[i + 1], f)
      const hole = mix(inner[i], inner[i + 1], f)
      const out = mix(1, rim * u, e(d, 0.1, 0.61)) - d
      const inside = d - (h < 0 ? h : hole) * u
      const ridge = max(0, 0.29 - abs(out - inside))
      const depth = mix(out, min(out, inside) - (ridge * ridge) / 1.16, open)
      if (depth * r < -3) continue
      const k = mix(curvature[i], curvature[i + 1], f)
      const off = mix(ripple[i], ripple[i + 1], f),
        off2 = mix(ripple2[i], ripple2[i + 1], f)
      const folds =
        sin(12 * d + phase + off * 22) +
        0.38 * sin(d * 27 + off2 * 51 + phase) +
        0.12 * sin(d * 43 + off * 68 - phase)
      const wave =
        1 +
        (k - 1 + q * 0.147 * folds) * e(d, 0.06, 0.5) +
        q *
          (0.16 * sin(dy * u * 10 + 4 * dx * u + phase) +
            0.055 * cos(dx * u * 18 - dy * u * 11 + 0.49 * phase))
      const rimRoll = (0.22 * depth) / (1 + 72 * depth * depth)
      const sheet = depth / (1 + 10 * max(0, depth))
      const z = mix(depth * (2 - depth), rimRoll + sheet * 0.46 * wave * wave, q)
      field[y * W + x] = r * r * z
    }
  }
  for (const jet of jets) {
    const push = e(t, 22.32 + jet.delay, 22.73 + jet.delay)
    if (push === 0) continue
    const j0 = ((jet.a + spin + PI) / TAU) * N
    const tip = outer[Math.floor(j0 + N) % N]
    const direction = jet.a + spin - 0.52 * q * (tip / r - 0.84)
    const size = 0.061 * r * push * (0.71 + jet.h)
    if (size > 0.5)
      bead(
        cx + (tip - size * 0.5) * cos(direction),
        cy + (tip - size * 0.5) * sin(direction),
        size,
        1.08,
        direction,
      )
    for (const d of jet.drops) {
      const q = e(t, 22.28 + jet.delay + d.lag, 22.7 + jet.delay + d.lag)
      const a = direction + (0.14 - 0.18 * spin) * q + d.offset * q
      const rad = r * d.size * push
      if (rad < 0.5) continue
      const span = r * (0.83 + jet.h * 0.55 + q * d.v * 0.79)
      bead(cx + span * cos(a), cy + span * sin(a) + 31 * q * q, rad, 1 + 0.69 * q, a)
    }
  }
}
function shade(t, r) {
  const b = img.data
  b.fill(0)
  const turn = (t - 22.3) * 0.51 - 0.25,
    lx = cos(turn),
    ly = sin(turn)
  const deep = e(t, 22.49, 22.98)
  for (let i = W + 1; i < W * (H - 1) - 1; i++) {
    const f = field[i]
    if (f < -r * 2 || (f < 0 && max(field[i - 1], field[i + 1], field[i - W], field[i + W]) <= 0)) continue
    const dx = 0.25 * (field[i - 1] - field[i + 1]),
      dy = 0.25 * (field[i - W] - field[i + W])
    const z = sqrt(max(0, f)),
      m = 1 / sqrt(dx * dx + dy * dy + z * z + 0.001)
    const nx = (dx * lx + dy * ly) * m,
      ny = (dy * lx - dx * ly) * m,
      nz = z * m
    const rx = 2 * nx * nz,
      ry = 2 * ny * nz,
      rz = 2 * nz * nz - 1
    const face = sat((rz + 0.43) * 6),
      key = rx + 0.38 * ry
    const a = sat((0.104 - abs(key + 0.58)) * 21) * sat((0.52 - abs(ry + 0.4)) * 13) * face
    const b1 = sat((0.024 - abs(key + 0.81)) * 51) * sat((0.54 - abs(ry + 0.51)) * 13) * face
    const c =
      sat((0.057 - abs(ry - 0.24 * rx + 0.41)) * 21) *
      sat((0.64 - abs(rx - 0.49)) * 14) *
      sat((-rz - 0.38) * 8)
    const light = (a * 0.76 + b1 * 0.65 + c * 0.91) * (1 - 0.48 * deep)
    const soft = exp(-((key + 0.52) ** 2 * 8 + (ry + 0.39) ** 2 * 3 + (rz - 0.28) ** 2 * 2))
    const v = nz - 0.5 - 0.22 * nx + 0.096 * sin(3 * ny)
    const hot = exp(-v * v * 23) * sat(ny + 0.42)
    const star = exp(-v * v * 540) * sat(ny + 0.45)
    const fresnel = (1 - nz) ** 3,
      red = sat(0.65 + 0.46 * ny + 0.19 * nx - 0.23 * nz)
    const j = i * 4
    b[j] = 42 + red * 166 + soft * 115 + hot * 164 + light * 247 + fresnel * 210
    b[j + 1] = 1 + red * 5 + soft * 21 + hot * 21 + star * 75 + light * 262 + fresnel * 138
    b[j + 2] = 13 + red * 16 + soft * 28 + hot * 8 + star * 27 + light * 221 + fresnel * 97
    b[j + 3] = 255 * sat(0.5 + f / (2 * sqrt(dx * dx + dy * dy + 0.01)))
  }
  ctx.putImageData(img, 0, 0)
}
export function splash(g, t) {
  const time = max(t - 22.23, 0)
  const r = 31 + 75 * e(t, 22.25, 22.59) + 3550 * time ** 3
  const cut = t - 22.83
  const h = cut < 0 ? cut * 3500 : 820 * cut + 4880 * cut ** 1.89
  const spin = -0.44 + 1.21 * e(t, 22.29, 23.41)
  const cx = W / 2 + 16 * sin(4 * spin),
    cy = H / 2 + 17 * sin(3 * spin)
  pour(t, r, h, cx, cy, spin)
  shade(t, r)
  local(g, e(t, 22.24, 22.42), () => {
    glow(g, 960, 540, min(1450, r * 2.7), "#f51a37", 0.39 * (1 - e(t, 22.81, 23.41)))
    g.drawImage(canvas, -8, -8)
  })
}
