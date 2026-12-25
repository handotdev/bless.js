export const chapters = [
  { path: "/start", title: "Quick start", hint: "Create a local app and make the first edit." },
  { path: "/routing", title: "Routing", hint: "Match a URL, keep a layout and add an API." },
  { path: "/data", title: "Data & privacy", hint: "Separate a loader from its public result." },
  { path: "/cache", title: "Caching", hint: "Share public results and invalidate them." },
  { path: "/debugging", title: "Debugging", hint: "Read a trace and fix a broken page." },
  { path: "/deployment", title: "Deployment", hint: "Publish the starter as a static page or run a Vessel server for dynamic routes, loaders and APIs." },
  { path: "/benchmarks", title: "Benchmarks", hint: "Compare server performance, browser startup and development speed across React frameworks." },
  { path: "/from-next", title: "From Next.js", hint: "Move one App Router page at a time." }
]

export const command = "npx create-vessel-app@latest my-app"
export const quickStart = [command, "cd my-app", "npm run dev"].join("\n")
