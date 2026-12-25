import sdk from "vessel-react/package.json" with { type: "json" }
import { siteName } from "./site"
import { siteOrigin } from "../lib/contents"
import { images } from "../lib/social-images.json"

const cards: Record<string, string> = images

type Props = { path: string; title: string; description: string }

export function Metadata({ path, title, description }: Props) {
  const url = siteOrigin + path
  const image = siteOrigin + cards[path]
  const label = path === "/" ? siteName + " - " + title : title + " · " + siteName
  return (
    <>
      <title>{label}</title>
      <link rel="canonical" href={url} />
      <meta name="generator" content={"Vessel " + sdk.version} />
      <meta name="description" content={description} />
      <meta property="og:type" content="website" />
      <meta property="og:site_name" content={siteName} />
      <meta property="og:url" content={url} />
      <meta property="og:title" content={label} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={image} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={label} />
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={label} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />
      <meta name="twitter:image:alt" content={label} />
    </>
  )
}
