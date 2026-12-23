// Test-only counters. No application or generator includes this module.
import { count } from "../../../lib/catalog.server"

let cancelled = 0

export async function GET(request: Request) {
  const mode = new URL(request.url).searchParams.get("mode")
  if (mode === "redirect") return new Response(null, { status: 303, headers: { Location: "/" } })
  if (mode === "error") throw new Error("BLESS_PRIVATE_6c9a42_fixture")
  if (mode === "abort" || mode === "stall") {
    await new Promise<void>(resolve => {
      const timer = setTimeout(resolve, mode === "stall" ? 14000 : 3000)
      request.signal.addEventListener("abort", () => {
        clearTimeout(timer)
        cancelled++
        resolve()
      }, { once: true })
    })
  }
  if (mode === "stream") {
    const encoder = new TextEncoder()
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode("first"))
        setTimeout(() => {
          if (!request.signal.aborted) { controller.enqueue(encoder.encode("last")); controller.close() }
        }, 160)
      }
    })
    return new Response(stream, { headers: { "Content-Type": "text/plain" } })
  }
  const headers = new Headers({ "X-Reply": "two" })
  headers.append("Set-Cookie","first=a; HttpOnly; Path=/")
  headers.append("Set-Cookie","second=b; HttpOnly; Path=/")
  return Response.json({ pid: process.pid, calls: count(), cancelled }, { headers })
}

export async function POST(request: Request) {
  const input = await request.text()
  return Response.json({ length: input.length, first: input.at(0) }, { status: 201 })
}
