export async function POST(request: Request) {
  const headers = new Headers({ "Cache-Control": "private, no-store" })
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return new Response(null, { status: 403, headers })
  if (request.headers.get("content-type") !== "application/x-www-form-urlencoded")
    return new Response(null, { status: 415, headers })
  const values = new URLSearchParams(await request.text()).getAll("intent")
  if (values.length !== 1 || !["save", "remove"].includes(values[0]))
    return new Response(null, { status: 400, headers })
  const cookie = values[0] === "save" ? "blue_hour=1" : "blue_hour=0; Max-Age=0"
  headers.set("Set-Cookie", cookie + "; HttpOnly; Path=/; SameSite=Lax")
  headers.set("Location", "/")
  return new Response(null, { status: 303, headers })
}
