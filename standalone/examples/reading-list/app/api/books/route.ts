import * as v from "valibot"
import { changeBook, listBooks } from "../../../books.server"

const id = v.pipe(v.number(), v.safeInteger(), v.minValue(1))
const action = v.union([
  v.strictObject({ add: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100)) }),
  v.strictObject({ id, finished: v.boolean() }),
  v.strictObject({ remove: id })
])

const headers = { "Cache-Control": "no-store" }

export async function GET() {
  return Response.json(await listBooks(), { headers })
}

export async function POST(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json")
    return Response.json({ error: "Use JSON." }, { headers, status: 415 })
  let input: unknown
  try { input = await request.json() }
  catch { return Response.json({ error: "Invalid JSON." }, { headers, status: 400 }) }
  const parsed = v.safeParse(action, input)
  if (!parsed.success)
    return Response.json({ error: "Invalid book change." }, { headers, status: 422 })
  return Response.json(await changeBook(parsed.output), { headers })
}
