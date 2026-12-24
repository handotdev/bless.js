import { invalidate } from "blessjs/server"

export async function POST() {
  await invalidate()
  return new Response(null, { status: 204 })
}
