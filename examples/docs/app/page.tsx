import { useState, useEffect, useLayoutEffect } from "react"
import { Link, type PageProps } from "blessjs"
import { load as example } from "./example/page"
import trials from "../public/benchmarks.json"
import { Site, Header, Starter, FooterLinks } from "./site"
import { FieldGuide } from "./features"
import { Artwork } from "./artwork"
import { Picker } from "./picker"
import { Benchmarks } from "./benchmarks"

const siteName = "Vessel"
const shareTitle = `${siteName} — The fastest React framework`
const shareDescription = "Next.js-style file routing with an ultra-fast runtime written in Blood."
const shareImage = "https://vesseljs.com/og.png"

export async function load() {
  const { records } = await example()
  return {
    records,
    benchmarks: { metrics: trials.metrics, headline: trials.headline, frameworks: trials.frameworks },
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
  const [arrival, enter] = useState(false)
  useLayoutEffect(() => {
    const root = document.documentElement
    const first = root.classList.contains("starting")
    root.classList.remove("starting")
    if (first && !window.scrollY) enter(true)
  }, [])
  useEffect(() => {
    if (!arrival) return
    const finish = () => enter(false)
    // Keep navigation available even if drawing fails or the tab loses its context.
    const timer = setTimeout(finish, 8500)
    window.addEventListener("keydown", finish)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("keydown", finish)
    }
  }, [arrival])
  return (
    <Site name={siteName}>
      <main className={"river" + (paused ? " still" : "") + (arrival ? " arriving" : "")}>
        <title>{shareTitle}</title>
        <meta name="description" content={shareDescription} />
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
        {arrival && <button className="loader" aria-label="Skip introduction" onClick={() => enter(false)} />}
        <section id="home">
          <Artwork kind="hero" paused={paused} arrival={arrival} onReveal={enter} />
          <Header />
          <div className="wrap">
            <h1 id="content" tabIndex={-1}>
              The fastest
              <br />
              React framework
            </h1>
            <p>
              Build full-stack React apps with file-based routing and a native HTTP server written in Blood.
            </p>
            <Starter id="heroStart" mode={mode} select={select} />
            <Link className="readDocs" href="/docs">
              Read the docs
            </Link>
          </div>
        </section>
        <FieldGuide ms={Number(data.benchmarks.headline.ttfb.toFixed(3))} paused={paused} />
        <Picker records={data.records} paused={paused} />
        <Benchmarks {...data.benchmarks} paused={paused} toggle={() => pause(!paused)} />
        <footer className="afterglow">
          <Artwork kind="sunset" paused={paused} />
          <Starter id="command" mode={mode} select={select} />
          <FooterLinks />
        </footer>
      </main>
    </Site>
  )
}
