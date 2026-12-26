import { useState, useEffect } from "react"
import { Link, type PageProps } from "vessel-react"
import { load as example } from "./example/page"
import { highlights } from "../lib/benchmarks.server"
import { Site, Header, Starter, FooterLinks } from "./site"
import { Metadata } from "./metadata"
import { landingAnalytics } from "../lib/analytics.server"
import { startLandingAnalytics } from "../lib/analytics"
import { headline } from "../lib/contents"
import { FieldGuide } from "./features"
import { Artwork } from "./artwork"
import { heroScript } from "../lib/river"
import { Picker } from "./picker"
import { BenchmarkHighlights } from "./benchmark-charts"

const shareDescription = "Everything you love about React, powered by a native server written in Blood."

export async function load() {
  const { records } = await example()
  return {
    analytics: landingAnalytics(),
    records,
    benchmarks: highlights(),
  }
}
export default function Home({ data }: PageProps<typeof load>) {
  const [mode, select] = useState(0)
  const [paused, pause] = useState(true)
  useEffect(() => startLandingAnalytics(data.analytics), [data.analytics])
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
        <Metadata path="/" title={headline.join(" ")} description={shareDescription} />
        <link rel="describedby" type="text/plain" href="/llms.txt" />
        <link rel="alternate" type="text/markdown" href="/start.md" />
        <section id="home">
          <Artwork kind="hero" paused={paused} />
          <Header />
          <div className="wrap">
            <h1 id="content" tabIndex={-1}>
              {headline[0] + " "}
              <br />
              {headline[1]}
            </h1>
            <p>{shareDescription}</p>
            <Starter id="heroStart" mode={mode} select={select} />
            <Link className="readDocs" href="/start">
              Read the docs
            </Link>
          </div>
          <script id="hero-frame">{heroScript}</script>
        </section>
        <FieldGuide version={data.benchmarks.frameworks.vessel.version} ms={Number(data.benchmarks.headline.median.toFixed(3))} paused={paused} />
        <Picker records={data.records} paused={paused} />
        <BenchmarkHighlights {...data.benchmarks} paused={paused} />
        <footer className="afterglow">
          <Artwork kind="sunset" paused={paused} />
          <Starter id="command" mode={mode} select={select} />
          <FooterLinks />
        </footer>
      </main>
    </Site>
  )
}
