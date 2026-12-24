const marker = "BLESS_STANDALONE_PRIVATE_d679a121"

// The verifier supplies an independent loopback process after the build.
// Each unique request returns a token known only to that process.
export async function observe(key: string, signal: AbortSignal, wait = false) {
  const port = process.env.BLESS_TEST_PORT
  if (!port || !/^[0-9]+$/.test(port)) throw Error(marker)
  const path = wait ? "hold" : "observe"
  const response = await fetch("http://127.0.0.1:" + port + "/" + path + "?id=" + encodeURIComponent(key), { signal })
  if (!response.ok) throw Error(marker)
  const result: { ticket: string } = await response.json()
  return result.ticket
}

export function deliberateFailure(): never {
  throw Error(marker)
}
