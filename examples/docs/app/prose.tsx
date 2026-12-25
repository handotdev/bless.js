import { Link } from "vessel-react"

export function prose(line:string) {
  return line.split(/(`[^`]+`|\[[^\]]+\]\((?:#|\/(?!\/)|https:\/\/)[^)]+\))/g).map((part,i)=>{
    if (i%2===0) return part
    if (part.startsWith("`")) return <code key={i}>{part.slice(1,-1)}</code>
    const end = part.indexOf("](")
    const href = part.slice(end+2,-1)
    const label = part.slice(1,end)
    if (href.endsWith(".zip")) return <a key={i} href={href} download>{label}</a>
    if (href.endsWith(".md")) return <a key={i} href={href}>{label}</a>
    if (href.startsWith("/")) return <Link key={i} href={href}>{label}</Link>
    return <a key={i} href={href}>{label}</a>
  })
}
