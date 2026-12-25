import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { pipeline } from "node:stream/promises"
import { pathToFileURL } from "node:url"
import { build } from "esbuild"
import { chromium } from "playwright"
import { duration, fps } from "./src/spec.js"
import { titles } from "./src/titles.js"

const dir = import.meta.dirname
const output = join(dir, "out")
const player = join(output, "Vessel.html")
const assets = join(dir, "../../examples/docs/public")
const [mode = "--export", ...args] = process.argv.slice(2)
const [start, end] = args.map(Number)
const total = duration * fps
const first = mode === "--clip" ? Math.round(start * fps) : 0
const last = mode === "--clip" ? Math.round(end * fps) : total

if (!(
  (["--export", "--player", "--graphics"].includes(mode) && !args.length) ||
  (mode === "--still" && args.length === 1 && start >= 0 && start < duration) ||
  (mode === "--clip" && args.length === 2 && start >= 0 && end <= duration && first < last)
)) {
  throw Error(
    "Usage: node tools/launch-video/render.mjs [--player | --clip START END | --still SECOND | --graphics]. Times are in seconds.",
  )
}

// Use the same numbers as the site. Reject stale counter outlines before rendering.
const stats = JSON.parse(readFileSync(join(assets, "benchmarks.json"), "utf8"))
const metrics = ["latency", "cpu", "memory"].map((key) => {
  const metric = stats.metrics.find((m) => m.key === key)
  return {
    ...metric,
    values: metric.values.map((item) => ({ ...item, name: stats.frameworks[item.id].name })),
  }
})
const latency = (id) => metrics[0].values.find((item) => item.id === id).value
const time = latency("vessel").toFixed(2)
const red = (100 - (100 * latency("vessel")) / latency("next")).toFixed(1)
if (!titles[time + " ms"] || !titles[red + "%"]) {
  throw Error(
    `The benchmarks changed. Check the results and regenerate the outlines for ${time} ms and ${red}% with titles.py.`,
  )
}

async function buildPlayer() {
  const bundle = await build({
    entryPoints: [join(dir, "src/player.js")],
    bundle: true,
    write: false,
    define: { DATA: JSON.stringify({ metrics, time, red }) },
  })
  const js = bundle.outputFiles[0].text.replaceAll("</script", "<\\/script")
  const font = readFileSync(join(assets, "type/sora.woff2"), "base64")
  const license = readFileSync(join(assets, "type/sora-LICENSE.txt"), "utf8")
  const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Vessel · Launch</title>
<style>
@font-face{font-family:Sora;font-weight:400 700;src:url(data:font/woff2;base64,${font})}
*{box-sizing:border-box}
body{margin:0;display:grid;place-content:center;background:#090708;color:#fff8f5;min-height:100dvh;font:14px Sora}
canvas{width:min(100vw,calc((100dvh - 60px)*16/9));height:auto}
div{display:flex;align-items:center;gap:14px;padding:8px 20px}
input{flex:1;min-width:0;accent-color:#ff7287}
button{background:#25171d;color:inherit;font:inherit;width:85px;height:40px;border-radius:20px;border:0;cursor:pointer}
output{font-variant-numeric:tabular-nums;min-width:16ch;text-align:right}
</style>
<canvas width="1920" height="1080" aria-label="Vessel introduction"></canvas>
<div><button>Play</button><input aria-label="Frame" type="range" min="0" value="0" step="1"><output></output></div>
<script>${js}</script>
<script type="text/plain" id="font-license">${license}</script>
</html>`
  mkdirSync(output, { recursive: true })
  writeFileSync(player, html)
  console.log(player)
}

async function setup(browser) {
  const page = await browser.newPage()
  await page.goto(pathToFileURL(player).href)
  await page.evaluate(() => {
    if (!window.ready) throw Error("The film failed to load")
    return window.ready
  })
  return page
}
async function image(page, second) {
  const jpeg = await page.evaluate((t) => window.frame(t), second)
  return Buffer.from(jpeg, "base64")
}
async function graphics(page) {
  const folder = join(output, "graphics")
  mkdirSync(folder, { recursive: true })
  for (const [i, metric] of metrics.entries()) {
    for (const portrait of [false, true]) {
      const suffix = portrait ? "-portrait.png" : "-wide.png"
      const chart = await page.evaluate(([i, v]) => window.graphic(i, v), [i, portrait])
      const poster = await page.evaluate(([i, v]) => window.poster(i, v), [i, portrait])
      writeFileSync(join(folder, metric.key + suffix), chart, "base64")
      writeFileSync(
        join(folder, "metric-" + ["time", "reduction", "javascript"][i] + suffix),
        poster,
        "base64",
      )
    }
  }
  console.log(folder)
}

// Compute two frames in parallel and feed the encoder in presentation order.
async function* frames(pages) {
  for (let i = first; i < last; i += pages.length) {
    const pair = pages.slice(0, last - i).map((page, j) => image(page, (i + j) / fps))
    yield* await Promise.all(pair)
    if ((i - first) % (fps * 3) === 0) console.log(i - first, "/", last - first)
  }
}
async function encode(pages) {
  const name = mode === "--clip" ? `Clip-${start}-${end}` : "Vessel"
  const file = join(output, name + ".mp4")
  const temp = join(output, `.${name}-${process.pid}.mp4`)
  const ff = spawn(
    "ffmpeg",
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-f",
      "image2pipe",
      "-c:v",
      "mjpeg",
      "-framerate",
      String(fps),
      "-i",
      "-",
      "-an",
      "-vcodec",
      "libx264",
      "-preset",
      "fast",
      "-threads",
      "5",
      "-crf",
      "16",
      "-vf",
      "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
      "-colorspace",
      "bt709",
      "-color_primaries",
      "bt709",
      "-color_trc",
      "bt709",
      "-movflags",
      "+faststart",
      temp,
    ],
    { stdio: ["pipe", "ignore", "inherit"] },
  )
  try {
    const [[code]] = await Promise.all([once(ff, "close"), pipeline(frames(pages), ff.stdin)])
    if (code !== 0) throw Error("FFmpeg exited with code " + code)
    renameSync(temp, file)
    console.log(file)
  } finally {
    if (ff.exitCode === null) ff.kill()
    rmSync(temp, { force: true })
  }
}

await buildPlayer()
if (mode !== "--player") {
  const browser = await chromium.launch({ channel: "chrome" })
  try {
    const page = await setup(browser)
    if (mode === "--graphics") await graphics(page)
    else if (mode === "--still") {
      const file = join(output, `Frame-${start}.jpg`)
      writeFileSync(file, await image(page, start))
      console.log(file)
    } else await encode([page, await setup(browser)])
  } finally {
    await browser.close()
  }
}
