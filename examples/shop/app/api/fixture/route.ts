import { invalidate } from "blessjs/server"
import { changeTitle } from "../../../lib/catalog.server"
import { readBody } from "../../../lib/body.server"

export async function POST(request: Request) {
  if (process.env.BLESS_TEST !== "1") return new Response(null, { status: 404 })
  const input = await readBody(request)
  if (typeof input?.slug !== "string" || typeof input.title !== "string" ||
      !input.title.trim() || input.title.length > 100) {
    return Response.json({ error: "Send a slug and a title of 1–100 characters." }, { status: 400 })
  }
  if (!changeTitle(input.slug, input.title)) return new Response(null, { status: 404 })
  await invalidate()
  return Response.json({ slug: input.slug, title: input.title })
}
