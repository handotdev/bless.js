// Paint the valley once per theme or size change, then animate just the current.
export function drawLandscape(canvas: HTMLCanvasElement, light: boolean) {
  const scale = Math.min(window.devicePixelRatio || 1, 2.5)
  const width = canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale))
  const height = canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale))
  const unit = height / 480
  const edge = width / unit / 2 + 20
  const g = canvas.getContext("2d")!
  const valley = document.createElement("canvas")
  valley.width = width
  valley.height = height
  const sky = valley.getContext("2d")!
  sky.setTransform(unit, 0, 0, unit, width / 2, 302 * unit)
  const { sin, cos, PI } = Math
  let seed = 937
  const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296

  function glow(rx: number, ry: number, colors: string[]) {
    sky.save()
    sky.scale(rx, ry)
    const gradient = sky.createRadialGradient(0, 0, 0, 0, 0, 1)
    colors.forEach((c, i) => gradient.addColorStop(i / (colors.length - 1), c))
    sky.fillStyle = gradient
    sky.fillRect(-1, -1, 2, 2)
    sky.restore()
  }

  glow(Math.max(840, edge * 1.24), 241, light
    ? ["#ffdc90", "#ffae6e", "#ff786c", "#ffb4a1", "#ffdfd7", "#fff8f500"]
    : ["#fff4aa", "#ff8858", "#ec2940", "#880821", "#350c19", "#0f0c0e00"])
  sky.fillStyle = light ? "#b8123d" : "#ffd3ac"
  for (let i = 0; i < 850; i++) {
    sky.globalAlpha = random() * (light ? .27 : .68)
    const size = .3 + random() ** 3 * 1.4
    sky.fillRect((random() * 2 - 1) * edge, -random() * 294, size, size)
  }
  sky.globalAlpha = 1
  const sun = sky.createLinearGradient(0, -56, 0, 0)
  sun.addColorStop(0, "#ffda98")
  sun.addColorStop(1, "#ffffde")
  sky.fillStyle = sun
  sky.beginPath()
  sky.arc(0, 0, 56, PI, 2 * PI)
  sky.fill()

  const bend = (t: number) => 87 * t * sin(6.6 * t - 1.05)
  const bank = (t: number) => 7 + 160 * t ** 2
  const depth = (t: number) => 174 * t ** 1.65
  const water = sky.createLinearGradient(0, 0, 0, 178)
  water.addColorStop(0, "#fff5b0")
  water.addColorStop(.21, light ? "#ff8669" : "#a80c2d")
  water.addColorStop(1, light ? "#ffe0d9" : "#190a13")
  sky.fillStyle = water
  sky.fillRect(-edge, 0, edge * 2, 180)
  for (const side of [-1, 1]) {
    sky.save()
    sky.scale(side, 1)
    const reach = Math.min(750, edge * 1.45)
    for (let j = 0; j <= 56; j++) {
      const t = j / 56
      const start = bank(t) + side * bend(t)
      sky.beginPath()
      for (let x = start; x <= edge; x += 13) {
        const u = (x - start) / reach
        const rise = 136 + 225 * t + 42 * sin(6 * u + 3 * t + side) + 18 * cos(15 * u + 3 * t)
        const y = depth(t) - u ** 1.28 * rise
        sky.lineTo(x, y)
        sky.lineTo(x + 13, y)
      }
      sky.strokeStyle = light ? `rgba(182,16,56,${.64 - t * .5})` : `rgba(255,73,91,${.88 - t * .7})`
      sky.lineWidth = .88
      sky.stroke()
      sky.lineTo(edge + 14, depth(t) + 1)
      sky.closePath()
      sky.fillStyle = light ? `rgb(255,${129 + 98*t},${120 + 100*t})` : `rgb(${83 - 66*t},9,${31 - 14*t})`
      sky.fill()
    }
    sky.restore()
  }
  glow(230, 34, ["#ffffec", "#ffce8399", "#ff873000"])

  const threads = Array.from({ length: 76 }, (_, i) => ({
    lane: i / 37.5 - 1, phase: random(), speed: .09 + .075 * random(), opacity: .14 + random() * .36,
  }))
  const current = g.createLinearGradient(0, 0, 0, 52)
  current.addColorStop(0, "#fff9cc00")
  current.addColorStop(.21, "#ff6747")
  current.addColorStop(1, "#d71640")
  return (time: number) => {
    g.clearRect(0, 0, width, height)
    g.drawImage(valley, 0, 0)
    g.save()
    g.setTransform(unit, 0, 0, unit, width / 2, 302 * unit)
    if (!light) g.globalCompositeOperation = "lighter"
    g.lineCap = "round"
    for (const { lane, phase, speed, opacity } of threads) {
      const x = (t: number) => bend(t) + bank(t) * (lane + .06 * sin(11*t - time + lane*3) * sin(t*PI))
      g.beginPath()
      for (let j = 0; j <= 64; j++) g.lineTo(x(j / 64), depth(j / 64))
      g.lineWidth = .9
      g.globalAlpha = opacity
      g.strokeStyle = light ? current : "#ff3446"
      g.stroke()
      for (const offset of [0, .5]) {
        const t = (time * speed + phase + offset) % 1
        const tail = Math.max(0, t - (offset ? .009 : .036))
        g.beginPath()
        g.moveTo(x(tail), depth(tail))
        g.lineTo(x(t), depth(t))
        g.globalAlpha = (.4 + opacity) * sin(t * PI)
        g.strokeStyle = "#ffedc7"
        g.lineWidth = .8 + t
        g.stroke()
      }
    }
    g.restore()
  }
}
