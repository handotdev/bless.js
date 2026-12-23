import { Link, type LoadContext, type PageProps } from "blessjs"
import { findRecord } from "../../../lib/catalog.server"
import { Save } from "../../picks"
import { Icon } from "../../icons"
import styles from "./record.module.css"

export const cache = { seconds: 60 } as const

export async function load({ params }: LoadContext<"slug">) {
  const record = findRecord(params.slug)
  if (!record) throw new Response(null, { status: 404 })
  return record
}

export default function Record({ data }: PageProps<typeof load>) {
  const { title, artist, slug, tracks } = data
  const side = tracks.length / 2
  const format = side === 2 ? "12″ EP · 45 rpm" : "LP · 33⅓ rpm"

  return (
    <main className="frame">
      <title>{`${title} by ${artist} · Runout Records`}</title>
      <Link href="/" className={styles.back}><Icon name="back" />All records</Link>
      <div className={styles.detail}>
        <div className={styles.jacket}>
          <div className={styles.vinyl} aria-hidden="true" />
          <div className="sleeve">
            <img src={`/sleeves/${slug}.svg`} width="720" height="720" alt={`${title} sleeve`} />
          </div>
        </div>
        <article className={styles.copy}>
          <p className={styles.kicker}>{data.genre} · {data.origin} · {data.year}</p>
          <h1>{title}</h1>
          <p className={styles.artist}>{artist}</p>
          <div className={styles.buy}>
            <strong>${data.price}</strong>
            <span>{format}</span>
            <Save slug={slug} title={title} expanded />
          </div>
          <p className={styles.note}>{data.note}</p>
          <section className={styles.tracklist} aria-labelledby="tracks">
            <h2 id="tracks">Tracklist</h2>
            <ol>
              {tracks.map(([name, duration], i) => (
                <li key={i}>
                  <span>{i < side ? "A" : "B"}{(i % side) + 1}</span>
                  <strong>{name}</strong>
                  <span>{duration}</span>
                </li>
              ))}
            </ol>
          </section>
          <p className={styles.label}>{data.label} · {data.code}</p>
        </article>
      </div>
    </main>
  )
}
