import { Link } from "vessel-react"

type Destination = { path: string; title: string; label: string }

function Arrow() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M3 10h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function PageNavigation({ back, next }: { back: Destination; next: Destination }) {
  return (
    <nav className="pageNavigation" aria-label="Page navigation">
      <Link href={back.path} className="back">
        <span><Arrow />{back.label}</span>
        <strong>{back.title}</strong>
      </Link>
      <Link href={next.path} className="next">
        <span>{next.label}<Arrow /></span>
        <strong>{next.title}</strong>
      </Link>
    </nav>
  )
}
