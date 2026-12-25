import type { ReactNode } from "react"
import { Link } from "vessel-react"

export default function WeatherLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <nav aria-label="Cities">
        <Link href="/weather/Oslo">Oslo</Link>
        {" · "}
        <Link href="/weather/Tokyo?units=F">Tokyo</Link>
      </nav>
      {children}
    </>
  )
}
