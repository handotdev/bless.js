import alpha15 from "../public/studies/alpha-15.json" with { type: "json" }
import cloudStudy from "../public/studies/alpha-15-cloud.json" with { type: "json" }
import alpha6 from "../public/studies/alpha-6.json" with { type: "json" }
import alpha13 from "../public/studies/alpha-13.json" with { type: "json" }
import { summarizeDelivery } from "./delivery.server.ts"
import { studies } from "./studies.ts"
import { format, median } from "./trial-stats.ts"
import type { Metric } from "./benchmarks.server.ts"

type Catalog = typeof alpha15 | typeof alpha6

// Only send the charts and server trials for the requested edition. The JSON
// download includes the individual browser launches and build measurements.
function chart(catalog: Catalog, key: string, detail: string): Metric {
  const { description, unit, precision } = catalog.metrics.find(m => m.key === key)!
  const observations: Record<string, Record<string, number[]>> = catalog.observations
  const values = Object.entries(observations[key])
    .map(([id, rounds]) => ({ id, value: median(rounds) }))
    .sort((a, b) => a.value - b.value)
  return { key, label: description, detail, unit, precision, values }
}

function cloudResults() {
  const { registered, defaultPair, expanded } = cloudStudy.summary
  const { cells, pairs, rounds, requests, passed, threshold, margin, flaggedPairs, cleanPasses } = registered
  const versions = (panel: typeof defaultPair) =>
    panel.cells[0].changes.find(change => change.other === "prior")!
  return {
    pairs, rounds, requests, passed, threshold, margin, flaggedPairs, cleanPasses,
    cells: cells.map(({ key, label, pairs, servers }) => ({
      key, label, pairs, servers: [...servers].sort((a, b) => a.p50 - b.p50),
    })),
    previous: { default: versions(defaultPair), standalone: versions(expanded) },
  }
}

function catalogReport(catalog: Catalog) {
  const extended = catalog === alpha15
  const { frameworks, studies } = catalog
  const linux = studies.find(s => s.key === "linux" && s.clients === 32)!
  const p50 = (id: string) => format(median(linux.series.find(row => row.id === id)!.median), 3) + " ms"
  const initial = chart(catalog, "js", "Gzipped external scripts")
  const interaction = chart(catalog, "resident", "Navigation to a working click")
  const cloud = extended ? cloudResults() : null
  const cloudTime = (id: string) => format(cloud!.cells[0].servers.find(row => row.id === id)!.p50, 2) + " ms"
  return {
    kind: "catalog" as const,
    trials: { frameworks, studies },
    cloud,
    highlights: cloud ? [
      [cloudTime("vessel"), "Cloud · standalone p50"],
      [cloudTime("default"), "Cloud · default p50"],
      [format(cloud.requests, 0), "Validated requests"],
    ] : [
      [p50("vessel"), "Standalone · p50"],
      [p50("default"), "Default · p50"],
      [format(median(catalog.observations.js.vessel), 3) + " kB", "Initial JavaScript"],
    ],
    browser: [initial, interaction],
    development: extended ? [
      chart(catalog, "build", "100 pages · Dependencies installed"),
      chart(catalog, "edit", "Save to two frames with state intact"),
    ] : [],
  }
}

function recordReport() {
  const release = summarizeDelivery(alpha13)
  const [form, counter] = release.initial
  const size = (page: typeof form) => format(page.values[0].value, 0) + " B"
  return {
    kind: "record" as const,
    release,
    frameworks: { vessel: { name: "Vessel", version: form.values[0].version }, next: { name: "Next.js App Router", version: form.values[1].version } },
    highlights: [
      [size(form), "Form · external JavaScript"],
      [size(counter), "With a React counter"],
      [format(release.packages[1].compressed, 0) + " B", "Compressed SDK"],
    ],
  }
}

export function studyReport(slug: string) {
  const study = studies.find(s => s.path === "/benchmarks/" + slug)
  if (!study) throw new Response("Study not found", { status: 404 })
  switch (study.version) {
    case "0.2.0-alpha.15": return { ...study, report: catalogReport(alpha15) }
    case "0.2.0-alpha.13": return { ...study, report: recordReport() }
    case "0.2.0-alpha.6": return { ...study, report: catalogReport(alpha6) }
    default: throw new Error("Missing measurements for " + study.version)
  }
}
