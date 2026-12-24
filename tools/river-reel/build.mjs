// Run from the repository root with an optional path for the portable guide exhibit.
import { build } from "esbuild"
import { readFileSync, writeFileSync, readdirSync } from "node:fs"

const docs = "examples/docs/"
const pub = docs + "public/"
const uri = (file, mime) => "data:" + mime + ";base64," + readFileSync(pub + file).toString("base64")
const assets = Object.fromEntries(
  readdirSync(pub + "river")
    .filter((f) => /^(arm|close|code|file|label-\d+|panel|record|turntable)\.svg$/.test(f))
    .map((f) => [f, uri("river/" + f, "image/svg+xml")]),
)
const css =
  readFileSync(docs + "app/turntable.css", "utf8") + readFileSync("tools/river-reel/reel.css", "utf8")
const fonts = Object.entries({ Inter: "inter", Sora: "sora", "PlexMono": "ibm-plex-mono" })
  .map(
    ([name, file]) =>
      '@font-face{font-family:"' +
      name +
      '";font-weight:100 900;src:url(' +
      uri("type/" + file + ".woff2", "font/woff2") +
      ")}",
  )
  .join("")
const bundle = await build({
  entryPoints: ["tools/river-reel/reel.jsx"],
  bundle: true,
  jsx: "automatic",
  minify: true,
  write: false,
  define: { "process.env.NODE_ENV": '"production"', RIVER_ASSETS: JSON.stringify(assets) },
})
const app = bundle.outputFiles[0].text.replaceAll("</script", "<\\/script")
writeFileSync(
  process.argv[2] || "Vessel-Showreel.html",
  `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Vessel · Motion studies</title><style>${fonts}${css}</style><main></main><script>${app}</script></html>`,
)
