import * as z from "zod"

// This module belongs only to the loader and the API.
export const label = z.strictObject({
  title: z.string().trim().min(1, { error: "A printed title cannot be blank." }).max(32),
  artist: z.string().trim().min(1).max(28),
  side: z.enum(["A", "B"])
})

export const sample = { title: "Milk Glass", artist: "Paper Canyon", side: "A" } as const

export function feedback(input: unknown) {
  const result = label.safeParse(input)
  if (result.success) return { ok: true, label: result.data } as const
  return { ok: false, error: "Enter a title, an artist and side A or B." } as const
}
