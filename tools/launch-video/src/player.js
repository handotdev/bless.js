import { draw, frame, graphic, poster } from "./film.js"
import { duration, fps } from "./spec.js"

const seek = document.querySelector("input")
const button = document.querySelector("button")
const counter = document.querySelector("output")
seek.max = duration * fps - 1
let start, request

function update(index) {
  seek.value = index
  const t = Number(seek.value) / fps
  counter.textContent = t.toFixed(3) + " s  ·  " + seek.value + " f"
  draw(t)
}
function stop() {
  cancelAnimationFrame(request)
  request = undefined
  button.textContent = "Play"
}
function advance(now) {
  const index = Math.max(0, Math.floor(((now - start) * fps) / 1000))
  update(index)
  if (index >= Number(seek.max)) stop()
  else request = requestAnimationFrame(advance)
}
button.onclick = () => {
  if (request !== undefined) return stop()
  if (seek.value === seek.max) update(0)
  start = performance.now() - (Number(seek.value) * 1000) / fps
  button.textContent = "Pause"
  request = requestAnimationFrame(advance)
}
seek.oninput = () => {
  stop()
  update(seek.value)
}
document.onkeydown = (event) => {
  if (event.code === "Space") {
    event.preventDefault()
    button.click()
  } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
    event.preventDefault()
    stop()
    update(Number(seek.value) + (event.key === "ArrowLeft" ? -1 : 1))
  }
}

window.ready = document.fonts.load('500 64px "Sora"').then(() => update(0))
window.frame = frame
window.graphic = graphic
window.poster = poster
