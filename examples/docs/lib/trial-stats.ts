// Keep medians and rounding identical in the interactive and Markdown tables.
const formats = new Map<number, Intl.NumberFormat>()

export function format(n: number, places: number) {
  let formatter = formats.get(places)
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: places,
      maximumFractionDigits: places,
    })
    formats.set(places, formatter)
  }
  return formatter.format(n)
}

export function median(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b)
  const i = Math.floor(sorted.length / 2)
  return (sorted[i] + sorted[sorted.length - 1 - i]) / 2
}
