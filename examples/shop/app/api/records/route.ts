import { findRecord, readPicks, setPick } from "../../../lib/catalog.server"
import { readBody } from "../../../lib/body.server"

const privateHeaders = { "Cache-Control": "private, no-store" }

export function GET(request: Request) {
  return Response.json({ picks: readPicks(request) }, { headers: privateHeaders })
}

export async function POST(request: Request) {
  const headers = new Headers(privateHeaders)
  const input = await readBody(request)
  if (typeof input?.slug !== "string" || typeof input.saved !== "boolean") {
    return Response.json({ error: "Send a record slug and a saved boolean." }, { status: 400, headers })
  }
  if (!findRecord(input.slug)) {
    return Response.json({ error: "Record not found." }, { status: 404, headers })
  }
  const picks = setPick(request, input.slug, input.saved, headers)
  return Response.json({ picks }, { headers })
}
