import type { ActionContext } from "blessjs"
import { findRecord, setPick } from "./catalog.server"

// The session and record are checked on the server. Sending the requested
// end state makes repeated submissions safe even before React has started.
export function changePick({ request, formData, params, headers }: ActionContext) {
  const slugs = formData.getAll("slug")
  const intents = formData.getAll("intent")
  const detail = (params as { slug?: string }).slug
  if (slugs.length !== 1 || (detail && detail !== slugs[0]) || !findRecord(slugs[0]))
    return { error: "Choose a record from the catalog." }
  if (intents.length !== 1 || !["save", "remove"].includes(intents[0]))
    return { error: "Choose Save or Remove." }
  setPick(request, slugs[0], intents[0] === "save", headers)
}
