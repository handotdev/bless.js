export const siteOrigin = "https://vesseljs.com"
export const headline = ["Full-stack React.", "Built for speed."]
export const pickerTitle = "Record picker"
export const selectorTitle = "Record selector"
export const changelog = {
  path: "/changelog",
  title: "Changelog",
  description: "New features, fixes and release notes for Vessel and create-vessel-app, from the latest release back to the first public alpha.",
}

export const chapters = [
  { path: "/start", title: "Quick start", hint: "Create a local app and make the first edit." },
  { path: "/migration", title: "Migration", hint: "Move an existing React app to Vessel one route at a time. Keep the original running until you’ve verified the result." },
  { path: "/routing", title: "Routing", hint: "Match a URL, keep a layout and add an API." },
  { path: "/data", title: "Data & privacy", hint: "Load data, handle forms and keep private values on the server." },
  { path: "/rendering", title: "Browser JavaScript", hint: "Build a page with no scripts, add one interactive control and set a JavaScript budget." },
  { path: "/cache", title: "Caching", hint: "Share public results and invalidate them." },
  { path: "/debugging", title: "Debugging", hint: "Read a trace and fix a broken page." },
  { path: "/deployment", title: "Deployment", hint: "Deploy a full-stack app on Vercel, run a Node.js server or export a static site." },
  { path: "/benchmarks", title: "Benchmarks", hint: "See what a form and a counter send to the browser. Explore server timings and package sizes by version." }
]

export const command = "npx create-vessel-app@latest my-app"
export const quickStart = [command, "cd my-app", "npm run dev"].join("\n")
