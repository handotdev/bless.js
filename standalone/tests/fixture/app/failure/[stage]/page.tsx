import type { LoadContext, PageProps } from "blessjs"
import { deliberateFailure } from "../../../lib/oracle.server"

export async function load({ params }: LoadContext<"stage">) {
  if (params.stage === "loader") deliberateFailure()
  if (params.stage === "missing") throw new Response(null, { status: 404 })
  if (params.stage === "invalid") return { value: Number.POSITIVE_INFINITY }
  if (params.stage === "redirect") {
    throw new Response(null, { status: 303, headers: { Location: "/hello/Redirected?note=Arrived" } })
  }
  return { value: 1 }
}

export default function Failure({ data }: PageProps<typeof load>) {
  if (data.value) throw Error("Deliberate component failure")
  return null
}
