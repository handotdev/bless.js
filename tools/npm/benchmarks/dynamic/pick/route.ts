import { setPick } from "../../lib/catalog.server"

// Local experiment for the Blue Hour record.
export async function POST(request: Request) {
  const headers = new Headers({ "Cache-Control": "private, no-store" })
  if (request.headers.get("origin") !== new URL(request.url).origin) return new Response(null, {status:403, headers})
  if (request.headers.get("content-type") !== "application/x-www-form-urlencoded")
    return new Response(null, {status:415, headers})
  const form = new URLSearchParams(await request.text())
  const intents = form.getAll("intent")
  const intent = intents[0]
  if (intents.length !== 1 || (intent !== "save" && intent !== "remove"))
    return new Response(null, {status:400, headers})
  setPick(request, "blue-hour", intent === "save", headers)
  headers.set("Location", "/")
  return new Response(null, {status:303, headers})
}
