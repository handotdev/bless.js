import { titles } from "./titles.js"
export const master = {
  headline: 192,
  label: 42,
  weight: 500,
  tracking: -0.03,
  center: 960,
  baseline: 610,
  gap: 42,
  signature: 96,
}
export const unit = master.headline / 1000
// Hold the same cap line, baseline and caption clearance throughout.
export const topLine = master.baseline - 750 * unit - master.gap
export const bottomLine = master.baseline + 19 * unit + master.gap + master.label * 0.75
function glyph(name, i) {
  const { boxes, cx } = titles[name]
  const [l, t, r, b] = boxes[i]
  return {
    x: master.center + ((l + r) / 2 - cx) * unit,
    y: master.baseline + ((t + b) * unit) / 2,
    rx: ((r - l) * unit) / 2,
    ry: ((b - t) * unit) / 2,
  }
}
export const zero = glyph("0 B", 0)
export const leftO = glyph("Blood", 2),
  rightO = glyph("Blood", 3)
export const halfLine = master.headline * 0.51
export const sizeRatio = master.headline / 352
export const duration = 30,
  fps = 60
