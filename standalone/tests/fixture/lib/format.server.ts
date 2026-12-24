import escape from "jsesc"

export function format(value: string) {
  return escape(value, { json: true })
}
