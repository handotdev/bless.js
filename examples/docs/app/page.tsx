import { useState, useEffect } from "react"
import { Link, type PageProps } from "blessjs"
import { load as example } from "./example/page"
import trials from "../public/benchmarks.json"
import { Site, Header, Starter, FooterLinks, siteName } from "./site"
import { FieldGuide } from "./features"
import { Artwork } from "./artwork"
import { heroScript } from "../lib/river"
import { Picker } from "./picker"
import { Benchmarks } from "./benchmarks"

const shareTitle = `${siteName} - Full-stack React. Built for speed.`
const shareDescription = "Everything you love about React, powered by a native server written in Blood."
const shareImage = "https://vesseljs.com/og.png"

export async function load() {
  const { records } = await example()
  // Show one React Router series. Development trials use the shared app build.
  const { "router-node": adapter, ...frameworks } = trials.frameworks
  frameworks.router = { ...adapter, name: "React Router" }
  const metrics = trials.metrics.map(metric => {
    const hasAdapter = metric.values.some(row => row.id === "router-node")
    if (!hasAdapter) return metric
    const values = metric.values
      .filter(row => row.id !== "router")
      .map(row => row.id === "router-node" ? { ...row, id: "router" } : row)
    return { ...metric, values }
  })
  return {
    records,
    benchmarks: { metrics, headline: trials.headline, frameworks },
  }
}
export default function Home({ data }: PageProps<typeof load>) {
  const [mode, select] = useState(0)
  const [paused, pause] = useState(true)
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)")
    function change() {
      pause(media.matches)
    }
    change()
    media.addEventListener("change", change)
    return () => media.removeEventListener("change", change)
  }, [])
  return (
    <Site>
      <main className={"river" + (paused ? " still" : "")}>
        <title>{shareTitle}</title>
        <meta name="description" content={shareDescription} />
        <link rel="describedby" type="text/plain" href="/llms.txt" />
        <link rel="alternate" type="text/markdown" href="/start.md" />
        <meta property="og:type" content="website" />
        <meta property="og:site_name" content={siteName} />
        <meta property="og:url" content="https://vesseljs.com/" />
        <meta property="og:title" content={shareTitle} />
        <meta property="og:description" content={shareDescription} />
        <meta property="og:image" content={shareImage} />
        <meta property="og:image:type" content="image/png" />
        <meta property="og:image:width" content="1200" />
        <meta property="og:image:height" content="630" />
        <meta property="og:image:alt" content={shareTitle} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={shareTitle} />
        <meta name="twitter:description" content={shareDescription} />
        <meta name="twitter:image" content={shareImage} />
        <meta name="twitter:image:alt" content={shareTitle} />
        <section id="home">
          <Artwork kind="hero" paused={paused} />
          <Header />
          <div className="wrap">
            <h1 id="content" tabIndex={-1}>
              Full-stack React.
              <br />
              Built for speed.
            </h1>
            <p>{shareDescription}</p>
            <Starter id="heroStart" mode={mode} select={select} />
            <Link className="readDocs" href="/start">
              Read the docs
            </Link>
          </div>
          <script id="hero-frame">{heroScript}</script>
        </section>
        <FieldGuide ms={Number(data.benchmarks.headline.median.toFixed(3))} paused={paused} />
        <Picker records={data.records} paused={paused} />
        <Benchmarks {...data.benchmarks} paused={paused} />
        <footer className="afterglow">
          <Artwork kind="sunset" paused={paused} />
          <Starter id="command" mode={mode} select={select} />
          <FooterLinks />
        </footer>
      </main>
    </Site>
  )
}
