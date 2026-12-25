export const chapters = [
  { path: "/start", title: "Quick start", hint: "Create a local app and make the first edit.", tags: "install installation npm npx starter dev setup blood node typescript react create-vessel-app vessel-react offline --no-install --yes port --engine" },
  { path: "/routing", title: "Routing", hint: "Match a URL, keep a layout and add an API.", tags: "links paths params layout css public tsx get methods api file routes" },
  { path: "/data", title: "Data & privacy", hint: "Separate a loader from its public result.", tags: "server load loaders hooks types json database headers cookies sqlite crate privacy record picker example hello" },
  { path: "/cache", title: "Caching", hint: "Share public results and invalidate them.", tags: "reuse fresh ttl cache policy invalidate coalesce" },
  { path: "/debugging", title: "Debugging", hint: "Read a trace and fix a broken page.", tags: "explain trace 404 500 errors bundle imports" },
  { path: "/deployment", title: "Deployment", hint: "Publish the starter as a static page or run a Vessel server for dynamic routes, loaders and APIs.", tags: "deploy runtime engine hosting static export vercel netlify cloudflare pages wrangler render railway port tls docker node blood https start standalone executable v8" },
  { path: "/benchmarks", title: "Benchmarks", hint: "Compare server performance, browser startup and development speed across React frameworks.", tags: "next performance measurements ssr latency speed tanstack react router app pages sqlite cpu memory" },
  { path: "/from-next", title: "From Next.js", hint: "Move one App Router page at a time.", tags: "nextjs migration react server components" }
]

export const command = "npx create-vessel-app@latest my-app"
export const quickStart = [command, "cd my-app", "npm run dev"].join("\n")
