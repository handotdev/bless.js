import { deliberateFailure, observe } from "../../../../lib/oracle.server"

type Context = { params: { key: string } }

export async function GET(request: Request, { params }: Context) {
  const query = new URL(request.url).searchParams
  if (params.key === "rejected") deliberateFailure()
  if (query.has("hold")) {
    const ticket = await observe(params.key, request.signal, true)
    return Response.json({ ticket })
  }
  const keys = query.getAll("tag")
  await new Promise<void>(resolve => setTimeout(resolve, 8))
  return Response.json({ slot: params.key, keys })
}

export async function POST(request: Request, { params }: Context) {
  const text = await request.text()
  const headers = new Headers({ "X-Saved": "yes" })
  headers.append("Set-Cookie", "first=one; HttpOnly; Path=/")
  headers.append("Set-Cookie", "second=two; HttpOnly; Path=/")
  return Response.json({ slot: params.key, text }, { status: 201, headers })
}
