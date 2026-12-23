import { metrics as results } from '../public/benchmarks.json'

type Metric = {
  key: string
  label: string
  unit: string
  description: string
  numbers: [blood: number, next: number]
}

// The downloadable trials also include the direct Node adapter as a control.
export const metrics: Metric[] = results.map(({ numbers: [blood, , next], ...metric }) => ({
  ...metric,
  numbers: [blood, next],
}))
