import { useState } from "react"
import type { LoadContext, PageProps } from "vessel-react"

export function load({ params }: LoadContext<"name">) {
  return { greeting: "Hello, " + params.name }
}

export default function Page({ data }: PageProps<typeof load>) {
  const [stars, setStars] = useState(0)

  return (
    <main>
      <h1>{data.greeting}</h1>
      <button onClick={() => setStars(stars + 1)}>
        Add a star · {stars}
      </button>
    </main>
  )
}
