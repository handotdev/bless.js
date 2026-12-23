import { randomUUID } from "node:crypto"

export function GET() {
  return Response.json({ station: "Listening room", tracks: 12, serial: randomUUID() })
}
