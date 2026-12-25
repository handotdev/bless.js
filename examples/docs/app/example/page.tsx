import type { PageProps } from "vessel-react"
import { catalog } from "../../lib/catalog.server"
import { Page } from "../site"
import { Metadata } from "../metadata"
import { pickerTitle } from "../../lib/contents"
import { Picker } from "../picker"

export async function load() {
  const [blue, melt, rain, soft] = await catalog()
  return { records: [blue, rain, melt, soft] }
}
export default function Example({ data }: PageProps<typeof load>) {
  return (
    <Page>
      <main className="landing">
        <Metadata
          path="/example"
          title={pickerTitle}
          description="Pick a record and inspect the React code. One Vessel loader fetches all four records in a single request."
        />
        <Picker records={data.records} standalone />
      </main>
    </Page>
  )
}
