import { useEffect, useState } from "react"

export const prerender = true

function Meter() {
  const [taps, setTaps] = useState<number[]>([])
  const [ready, setReady] = useState(false)
  useEffect(() => setReady(true), [])
  function tap() {
    const now = performance.now()
    setTaps(previous => now - (previous.at(-1) ?? 0) > 3000
      ? [now] : [...previous.slice(-7), now])
  }
  const elapsed = taps.length > 1 ? taps[taps.length - 1] - taps[0] : 0
  const tempo = elapsed > 0
    ? Math.round(60000 * (taps.length - 1) / elapsed)
    : null
  return (
    <div className="meter">
      <output aria-live="polite">{tempo || "···"} <small>BPM</small></output>
      <div className="actions">
        <button disabled={!ready} onClick={tap}>{ready ? "Tap the beat" : "Enable JavaScript to tap"}</button>
        <button disabled={!taps.length} onClick={() => setTaps([])}>Reset</button>
      </div>
    </div>
  )
}

export default function Tempo() {
  return (
    <main>
      <title>Tap tempo | Side A</title>
      <h1>Tap tempo</h1>
      <p>Tap along to a record. Pause for three seconds to start a new count on your next tap.</p>
      <aside><Meter /></aside>
    </main>
  )
}
