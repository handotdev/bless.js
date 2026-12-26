// The downloads keep their original keys and labels. Use the same definitions
// on the homepage, in the full report and in the Markdown edition.
const labels: Record<string, [string, string]> = {
  latency: ["Median response time", "Time from sending a request to receiving the full HTML page."],
  memory: ["Server memory", "RAM used by the server and its child processes."],
  js: ["Initial JavaScript", "Size of external scripts on the first page load, compressed with gzip."],
  build: ["Production build time", "Time to build the app after installing dependencies."],
  "build-size": ["Production build size", "Size of the output folder for the same 100-page app on macOS."],
  "cloud-p50": ["Median response time", "The middle response time for a page served in the cloud."],
  "cloud-p95": ["95th percentile response time", "The time by which 95% of requests finished in a test round."],
  edit: ["Time to see an edit", "Time from saving a change to seeing it in the browser."],
  cpu: ["CPU time per request", "CPU time the server used to generate one page."],
  median: ["Response time on macOS", "Median time to receive the same page when the server runs on macOS."],
  rss: ["Server memory on macOS", "RAM used by the same server processes during the macOS test."],
  click: ["First click after startup", "Time from starting the server until a click changes the counter."],
  html: ["First page after startup", "Time from starting the server until the browser receives the page’s HTML."],
  nav: ["Page navigation", "Time to return from a record to the catalog without reloading the site."],
  paint: ["First contentful paint", "Time until the browser first shows text or an image."],
  resident: ["First click on a running server", "Time from opening the page until a click changes the counter."],
  startup: ["Development server startup", "Time from starting the development server until the counter responds."],
  rebuild: ["Rebuild after an edit", "Time to rebuild the production app after changing one heading."],
}

export function describeMetric<T extends { key: string, label: string, detail: string }>(metric: T): T {
  const copy = labels[metric.key]
  return copy ? { ...metric, label: copy[0], detail: copy[1] } : metric
}

const tasks: Record<string, string> = {
  html: "Render a page", api: "Call a JSON API", shop: "Browse and save records",
  static: "Serve a small SVG", wave: "Serve a large SVG",
  browser: "Open a record page", warm: "Open a page on a running server", index: "Open the catalog",
  build: "Build for production", edit: "Rebuild after an edit", repeat: "Rebuild without changes",
  launch: "Start the server",
}

export function testLabel(id: string, label: string) {
  const task = id.replace(/^single-/, "")
  const name = tasks[task] ?? label.replace("Fresh HTML", "Render a page")
  return id.startsWith("single-") ? name + " · 1 client" : name
}
