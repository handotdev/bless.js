import { randomUUID } from "node:crypto"

const catalog = [
  "Blue Hour", "Silver Line", "Red Planet", "Water Music",
  "Paper Planes", "First Light", "Soft Focus", "Night Drive",
  "Near Field", "Main Street", "Midnight Sun", "After Rain"
].map((title, index) => ({
  id: String(index + 1).padStart(2, "0"),
  title
}))

export async function readRecord(slug: string) {
  const offset = [...slug].reduce((n, letter) => n + letter.charCodeAt(0), 0) % catalog.length
  const tracks = catalog.slice(offset).concat(catalog.slice(0, offset))
  return { slug, serial: randomUUID(), tracks }
}
