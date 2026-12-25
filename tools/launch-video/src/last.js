import { lids } from "./blink.js"
import { local, zoom, sat, paint, glow, e, grad, layout, word, ivory, out, paths, rose, mix } from "./lib.js"
import { master } from "./spec.js"
// The symbol assembles at the optical center. As it shifts left, the
// lettering follows it into the exact proportions of the static signature.
const lockup = layout(960, 540, master.signature)
function logo(g, t) {
  const left = e(t, 25.97, 26.36),
    right = e(t, 26.02, 26.48)
  const shift = e(t, 26.56, 27.3)
  const x = mix(lockup.cx, lockup.x, shift)
  zoom(g, x, lockup.y, lockup.w / 260, () => {
    g.translate(-130, -120.1945487)
    g.fillStyle = rose
    local(g, e(left, 0, 0.79), () => {
      g.translate(-37 * (1 - left), -67 * (1 - left))
      g.rotate(-0.08 * (1 - left))
      g.fill(paths[0])
    })
    local(g, e(right, 0, 0.82), () => {
      g.translate(41 * (1 - right), -70 * (1 - right))
      g.rotate(0.056 * (1 - right))
      g.fill(paths[1])
    })
  })
  const visible = e(t, 26.6, 27.32)
  if (visible <= 0) return
  const offset = (960 - lockup.x) * (1 - e(t, 26.61, 27.32))
  const edge = mix(-94, 693, visible)
  const fill =
    visible === 1 ? ivory : grad(g, edge - 93, 0, edge + 93, 0, [ivory, ivory + "bc", ivory + "00"])
  word(g, { ...lockup, tx: lockup.tx + offset }, fill)
}

export function closing(g, t, before) {
  const shut = e(t, 25.57, 25.93),
    open = out(t, 25.99, 26.75)
  const f = 1.48 * (1 - shut + open) + 2.75 * (1 - e(t, 25.56, 25.8) + e(t, 26.09, 26.56))
  paint(g, "#070508")
  local(g, 1, () => {
    lids(g, f)
    g.clip()
    if (t < 25.96) before()
    else {
      paint(g, "#10090e")
      const settle = e(t, 26.11, 28.44)
      glow(g, 960, 546, 1040, "#741127", 0.35 * (1 - settle))
      zoom(g, 960, 540, 1, () => {
        g.scale(1, 0.36 + 0.7 * settle)
        glow(g, 0, 0, 900, "#fc2337", 0.38 * (1 - settle) ** 3)
      })
      local(g, 1 - e(t, 28.04, 28.5), () => logo(g, t))
    }
  })
  if (f < 1.48) {
    local(g, 0.78 * (1 - e(f, 0.1, 1.48)), () => {
      lids(g, f)
      g.strokeStyle = grad(g, 0, 0, 1920, 0, ["#68031c", "#ff7757", "#ffcf81", "#ff5533", "#68031c"])
      g.lineWidth = 1.7
      g.stroke()
    })
    local(g, 0.64 * (1 - sat(f)), () =>
      zoom(g, 960, 540, 1, () => {
        g.scale(1, 0.074)
        glow(g, 0, 0, 1000, "#ff4532", 1)
      }),
    )
  }
}
