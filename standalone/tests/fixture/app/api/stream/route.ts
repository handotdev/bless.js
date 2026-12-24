import { observe } from "../../../lib/oracle.server"

export function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("id") ?? ""
  const encoder = new TextEncoder()
  return new Response(new ReadableStream({
    async start(controller) {
      controller.enqueue(encoder.encode("early\n"))
      const ticket = await observe(key, request.signal, true)
      controller.enqueue(encoder.encode(ticket))
      controller.close()
    }
  }), { headers: { "Content-Type": "text/plain" } })
}
