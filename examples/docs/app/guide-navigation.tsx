import { useEffect, useRef } from "react"
import { Link } from "vessel-react"
import { useActiveSection } from "./use-active-section"
import { guideGroups } from "../lib/contents"

type Section = { id: string, title: string, divider?: boolean }

function Guides({ path }: { path: string }) {
  return <nav className="guides" aria-label="Guide">
    {guideGroups.map(group => <div key={group.title}>
      <span className="eyebrow">{group.title}</span>
      {group.pages.map(page => <Link key={page.path} href={page.path}
        aria-current={page.path === path ? "page" : undefined}>{page.title}</Link>)}
    </div>)}
  </nav>
}

export function GuideNavigation({ path, sections }: { path: string, sections: Section[] }) {
  const active = useActiveSection(sections)
  const outline = useRef<HTMLElement>(null)
  const mobile = useRef<HTMLDivElement>(null)

  // Keep the current heading visible in long outlines without scrolling the article.
  useEffect(() => {
    const nav = outline.current
    const link = nav?.querySelector<HTMLElement>('[aria-current="location"]')
    if (!nav || !link || !nav.offsetHeight) return
    const top = link.offsetTop - nav.scrollTop
    if (top < 0) nav.scrollTop = link.offsetTop
    else if (top + link.offsetHeight > nav.clientHeight)
      nav.scrollTop = link.offsetTop + link.offsetHeight - nav.clientHeight
  }, [active])

  function close(restoreFocus = false) {
    const panel = mobile.current?.querySelector<HTMLDetailsElement>("details[open]")
    if (!panel) return
    panel.open = false
    if (restoreFocus) panel.querySelector("summary")?.focus()
  }

  useEffect(() => {
    function outside(event: Event) {
      if (!mobile.current?.contains(event.target as Node)) close()
    }
    document.addEventListener("pointerdown", outside)
    document.addEventListener("focusin", outside)
    return () => {
      document.removeEventListener("pointerdown", outside)
      document.removeEventListener("focusin", outside)
    }
  }, [])

  const links = sections.map(s => <a key={s.id} href={"#" + s.id}
    className={s.divider ? "divider" : undefined}
    aria-current={active === s.id ? "location" : undefined}>{s.title}</a>)

  return <>
    <aside><Guides path={path}/></aside>
    <div className="guideMenus" ref={mobile}
      onClick={e => { if ((e.target as HTMLElement).closest("a")) close() }}
      onKeyDown={e => { if (e.key === "Escape") close(true) }}>
      <details name="docs-menu" className="guidePicker">
        <summary>All guides</summary>
        <Guides path={path}/>
      </details>
      <details name="docs-menu">
        <summary>On this page</summary>
        <nav className="sectionLinks" aria-label="On this page">{links}</nav>
      </details>
    </div>
    <nav ref={outline} className="outline sectionLinks" aria-label="On this page">
      <span className="eyebrow">On this page</span>
      {links}
    </nav>
  </>
}
