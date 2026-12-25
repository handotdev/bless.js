import { mkdirSync, readFileSync, writeFileSync, readdirSync, unlinkSync, rmdirSync } from "node:fs"
import { createHash } from "node:crypto"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

export const bench = dirname(fileURLToPath(import.meta.url))
export const root = dirname(bench)
export const appPath = engine => join(bench, engine === "next" ? "next" : "bless")
export const common = file => readFileSync(join(bench, "shared", file), "utf8")

// An uncompressed record-sleeve graphic with a deterministic audio waveform.
export const wave = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 900">',
  '<path fill="#faf6ec" d="M0 0h900v900H0z"/>',
  '<g stroke="#ac2215" stroke-width="1.5">',
  ...Array.from({ length: 400 }, (_, i) => {
    const amplitude = 10 + (i * i * 13 + i * 31) % (350 - Math.abs(i - 200))
    return `<path d="M${50 + 2 * i} ${450 - amplitude}v${2 * amplitude}"/>`
  }),
  '</g><text x="50" y="830" font-size="58">Listening room</text></svg>\n'
].join("\n")

export function page({ next, slug, cached = false, base = "../../" }) {
  const path = slug ? JSON.stringify(slug) : next ? "(await params).slug" : "params.slug"
  const imports = `import { readRecord } from "${base}catalog.server"
import View from "${base}view"
`
  if (next) {
    const props = slug ? "" : "{ params }: { params: Promise<{ slug: string }> }"
    return `import { connection } from "next/server"
${cached ? 'import { unstable_cache } from "next/cache"\n' : ''}${imports}
${cached ? 'const readCached = unstable_cache(readRecord, ["archive"], { revalidate: 60 })\n\n' : ''}export default async function Page(${props}) {
  await connection()
  return <View data={await ${cached ? 'readCached' : 'readRecord'}(${path})} />
}
`
  }
  return `import type { ${slug ? "" : "LoadContext, "}PageProps } from "blessjs"
${imports}
${cached ? "export const cache = { seconds: 60 } as const\n\n" : ""}export async function load(${slug ? "" : '{ params }: LoadContext<"slug">'}) {
  return readRecord(${path})
}

export default function Page({ data }: PageProps<typeof load>) {
  return <View data={data} />
}
`
}

export function generate(engine, pageCount = 100, dir = appPath(engine)) {
  if (!Number.isInteger(pageCount) || pageCount < 3 || pageCount > 10000) {
    throw new Error("Specify 3–10000 pages per fixture")
  }
  const next = engine === "next"
  const hash = createHash("sha256")
  const put = (file, content) => {
    const path = join(dir, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, content)
    hash.update(file + "\0" + content + "\0")
  }
  // The only files removed here are numbered fixture modules we created ourselves.
  const sets = join(dir, "app/sets")
  mkdirSync(sets, { recursive: true })
  for (const name of readdirSync(sets, { withFileTypes: true })) {
    if (name.isDirectory() && /^r\d{4}$/.test(name.name) && Number(name.name.slice(1)) > pageCount - 3) {
      const path = join(sets, name.name, "page.tsx")
      if (readFileSync(path, "utf8") !== page({ next, slug: name.name })) {
        throw new Error("Please move the edited fixture page aside first: " + path)
      }
      unlinkSync(path)
      rmdirSync(dirname(path))
    }
  }
  const link = next ? '"use client"\nimport Link from "next/link"\n' : 'import { Link } from "blessjs"\n'
  const view = common("view.tsx")
  put("app/view.tsx", link + (next ? view.replace("<Link href=", "<Link prefetch={false} href=") : view))
  put("app/catalog.server.ts", common("catalog.server.ts"))
  put("app/style.css", common("style.css"))
  put("app/api/pulse/route.ts", common("route.ts"))
  put("public/poster.svg", common("poster.svg"))
  put("public/wave.svg", wave)
  const body = "<header>Frequency FM</header>{children}"
  put("app/layout.tsx", `import "./style.css"

export default function Layout({ children }: { children: React.ReactNode }) {
  return ${next ? '<html lang="en"><body>' + body + '</body></html>' : '<>' + body + '</>'}
}
`)
  put("app/page.tsx", page({ next, slug: "index", base: "./" }))
  put("app/records/[slug]/page.tsx", page({ next }))
  put("app/archive/[slug]/page.tsx", page({ next, cached: true }))
  for (let i = 1; i <= pageCount - 3; ++i) {
    const slug = "r" + String(i).padStart(4, "0")
    put("app/sets/" + slug + "/page.tsx", page({ next, slug }))
  }
  return { pages: pageCount, api: 1, sha256: hash.digest("hex") }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const engine of ["next", "bless"]) console.log(engine, generate(engine, Number(process.argv[2] || 100)))
}
