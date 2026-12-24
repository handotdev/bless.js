import { useState, useEffect } from "react"
import { Link, type LoadContext, type PageProps } from "blessjs"
import { load as example } from "./example/page"
import trials from "../public/benchmarks.json"
import { Header, Starter, FooterLinks } from "./site"
import { FieldGuide } from "./features"
import { HeroArt, Lake, LiquidMark } from "./scenery"
import { Picker } from "./picker"
import { Benchmarks } from "./benchmarks"
const shareTitle = "Bless — The fastest React framework"
const shareDescription = "Next.js-style file routing with an ultra-fast runtime written in Blood."
const shareImage = "https://blessjs.com/og.png"

export async function load({ request }: LoadContext) {
  const { records } = await example()
  const hero = new URL(request.url).searchParams.get("hero")
  return {
    records,
    metrics: trials.metrics,
    hero: hero === "center" || hero === "stacked" ? hero : "left",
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
    <main className={paused ? "landing motion-off" : "landing"}>
      <title>{shareTitle}</title>
      <meta name="description" content={shareDescription} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content="Bless" />
      <meta property="og:url" content="https://blessjs.com/" />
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
      <section id="home" className={data.hero + "Hero"}>
        <Header />
        {data.hero === "center" ? <HeroArt paused={paused} /> : <LiquidMark paused={paused} />}
        <div id="intro">
          <h1 id="content" tabIndex={-1}>
            The fastest{data.hero === "stacked" ? " " : <br />}React framework
          </h1>
          <p>
            Next.js-style file routing with an {data.hero === "center" && <br />}ultra-fast runtime written in
            Blood.
          </p>
          <Starter id="heroStart" mode={mode} select={select} />
          <Link className="readDocs" href="/docs">
            Read the docs
          </Link>
        </div>
      </section>
      <FieldGuide />
      <Picker records={data.records} paused={paused} />
      <Benchmarks metrics={data.metrics} paused={paused} toggle={() => pause(!paused)} />
      <Lake paused={paused}>
        <Starter id="command" mode={mode} select={select} />
        <FooterLinks />
      </Lake>
    </main>
  )
}
