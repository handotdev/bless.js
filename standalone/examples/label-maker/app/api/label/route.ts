import { feedback } from "../../../lib/label.server"

export async function POST(request: Request) {
  let input: unknown
  try {
    input = await request.json()
  } catch {
    return Response.json({ ok: false, error: "Expected JSON." }, { status: 400 })
  }
  const result = feedback(input)
  return Response.json(result, { status: result.ok ? 200 : 422 })
}
