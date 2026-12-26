import { local, e, ivory } from "./lib.js"
import { master, unit, halfLine } from "./spec.js"
import { titles } from "./titles.js"

export const depth = 1900
export const follow = (t) => depth * e(t, 4.32, 5.92)

// Keep the original line metrics. Each word settles on its shaped position,
// so nothing jumps when the last word comes into focus.
function compose(lines) {
  return lines.flatMap((name, i) => {
    const { cx, paths } = titles[name]
    const y = master.baseline + (i ? 1 : -1) * halfLine
    const matrix = new DOMMatrix().translate(master.center, y).scale(unit).translate(-cx, 0)
    let index = 0
    return name.split(" ").map((word) => {
      const path = new Path2D()
      for (let j = 0; j < word.length; j++) path.addPath(new Path2D(paths[index++]), matrix)
      return path
    })
  })
}
const claim = compose(["The fastest", "React framework"])
const clientCopy = compose(["No client-side", "JavaScript"])

function words(g, paths, t, start, stagger, settle, alpha) {
  if (t <= start || alpha === 0) return
  g.fillStyle = ivory
  paths.forEach((path, j) => {
    const elapsed = t - start - j * stagger
    if (elapsed <= 0) return
    const rest = 1 - e(elapsed, -0.044, settle)
    local(g, alpha * e(elapsed, 0, settle * 0.74), () => {
      if (rest > 0.09) g.filter = "blur(" + 9 * rest * rest + "px)"
      g.translate(0, 46 * rest)
      g.fill(path)
    })
  })
}
export function leading(g, t) {
  if (t < 2.96 || t >= 7.08) return
  const scroll = follow(t)
  local(g, 1, () => {
    g.translate(0, -95 - scroll * 0.77)
    words(g, claim, t, 2.96, 0.06, 0.25, 1 - e(t, 4.27, 4.79))
  })
  local(g, 1, () => {
    g.translate(0, (depth - scroll) * 0.68)
    words(g, clientCopy, t, 5.37, 0.085, 0.29, 1)
  })
}
