import type { PageProps } from "blessjs"
import { catalog } from "../../lib/catalog.server"
import { Page } from "../site"
import { Picker } from "../picker"

export async function load() {
  const [blue, melt, rain, soft] = await catalog()
  return { records: [blue, rain, melt, soft] }
}
export default function Example({ data }: PageProps<typeof load>) {
  return (
    <Page>
      <main className="landing">
        <title>Record picker — VesselJS</title>
        <Picker records={data.records} standalone />
      </main>
    </Page>
  )
}
