import { median } from "./trial-stats.ts"
import delivery from "../public/delivery.json" with { type: "json" }

// Only send the summaries to a route. The observations are a separate download.
export function summarizeDelivery({ runs, packages }: typeof delivery) {
  const { sdk, versions } = runs[0]
  const engines = [
    ["standalone", "Blood + V8"],
    ["blood", "Blood + Node"],
    ["node", "Node only"],
    ["next", "Next.js"],
  ] as const

  // The comparison tests verify that both runs and all three Vessel engines agree.
  const initial = (["form", "control"] as const).map(variant => ({
    key: "initial-" + variant,
    group: "Browser",
    label: variant === "form" ? "Native form" : "Form with a counter",
    detail: variant === "form"
      ? "Initial JavaScript for a page with a Save button"
      : "Initial JavaScript after adding a React counter",
    precision: 0,
    unit: "B",
    values: (["vessel", "next"] as const).map(id => {
      const engine = id === "vessel" ? "standalone" : "next"
      const visits = runs.flatMap(run => run.wire.filter(row =>
        row.javaScriptEnabled && row.engine === engine && row.variant === variant))
      return {
        id,
        version: id === "vessel" ? sdk.version : versions.next,
        value: median(visits.map(row => row.jsBytes!)),
        inline: median(visits.map(row => row.inline.reduce((sum, tag) => sum + tag.bytes, 0))),
        html: median(visits.map(row => row.htmlBytes)),
      }
    }),
  }))

  const release = {
    initial,
    packages: packages.map(({version, compressed}) => ({version, compressed})),
    reads: runs.map(run => [16, 1].map(clients => ({
      clients,
      rows: engines.map(([engine, name]) => {
        const blocks = run.http.filter(row => row.engine === engine && row.clients === clients)
        const field = (key: "perSecond" | "p50" | "p95" | "p99") => median(blocks.map(row => row[key]))
        return { engine, name, rate: field("perSecond"), p50: field("p50"), p95: field("p95"), p99: field("p99") }
      }),
    }))),
  }
  return release
}

export const release = summarizeDelivery(delivery)
