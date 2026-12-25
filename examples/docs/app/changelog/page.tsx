import { useLayoutEffect } from "react"
import { Link, type PageProps } from "vessel-react"
import { changelog } from "../../lib/contents"
import { releases } from "../../lib/releases.server"
import { Metadata } from "../metadata"
import { Page } from "../site"
import { PageNavigation } from "../page-navigation"
import "./style.css"

export function load() {
  const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" })
  return {
    releases: releases.map(release => ({
      ...release,
      date: date.format(new Date(release.published)),
    })),
  }
}

export default function Changelog({ data }: PageProps<typeof load>) {
  const latest = "v" + data.releases[0].version
  useLayoutEffect(() => {
    // Manual scroll restoration can leave a refreshed release URL at the top.
    if (window.scrollY === 0 && location.hash.startsWith("#v")) {
      document.getElementById(location.hash.slice(1))?.scrollIntoView()
    }
  }, [])

  return (
    <Page current="changelog">
      <Metadata {...changelog} />
      <main className="changelog">
        <h1>{changelog.title}</h1>
        {data.releases.map(({ version, published, date, title, notes, guide }, index) => (
          <article key={version} id={"v" + version} aria-labelledby={"title-" + version}>
            <div className="release-info">
              <a href={"https://www.npmjs.com/package/vessel-react/v/" + version} aria-label={"Vessel v" + version + " on npm"}>
                v{version}
                <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M4 12 12 4M4 4h8v8" fill="none" stroke="currentColor" strokeWidth="1.5" />
                </svg>
              </a>
              <time dateTime={published} title={published.slice(11, 16) + " UTC"}>{date}</time>
              {index === 0 && <span>Latest</span>}
            </div>
            <div className="release-body">
              <h2 id={"title-" + version}>
                <a href={"#v" + version}>{title}<span aria-hidden="true">#</span></a>
              </h2>
              {notes.map(note => (
                <p key={note}>
                  {note.split("`").map((part, i) => i % 2 ? <code key={i}>{part}</code> : part)}
                </p>
              ))}
              {guide && <Link href={guide.href}>{guide.label} <span aria-hidden="true">→</span></Link>}
            </div>
          </article>
        ))}
        <PageNavigation
          back={{ path: "#" + latest, title: latest, label: "Latest release" }}
          next={{ path: "/start#upgrade", title: "Upgrade Vessel", label: "Guide" }}
        />
      </main>
    </Page>
  )
}
