// Only the summaries go into the page. The separate download includes each anonymous block.
export type ReleaseMetric = "p50" | "p95" | "p99" | "cpu"
type ReleaseStat = { before: number; after: number; wins: number; paired: number }
export type SdkChanges = {
  id: string
  label: string
  rows: { id: string; label: string; clients: number; values: Record<ReleaseMetric, ReleaseStat> }[]
}
export type CloudServer = {
  id: string
  rate: number
  p50: number
  p95: number
  p99: number
  ttfb: number
}
type PairedChange = {
  current: string
  other: string
  pct: number
  ms: number
  improved: number
  lower: number
  upper: number
}
type CloudExperiment = {
  pairs: number
  rounds: number
  seconds: number
  warmupSeconds: number
  requests: number
  errors: number
  flaggedPairs: number
  flags: Record<string, number>
  cells: {
    key: string
    label: string
    pairs: number
    flaggedPairs: number
    flaggedBlocks: number
    servers: CloudServer[]
    changes: PairedChange[]
  }[]
}
export type CloudResults = {
  version: string
  previous: string
  clients: number
  registered: CloudExperiment & {
    decision: string
    passed: number
    threshold: number
    margin: number
    cleanPasses: number
    interval: number[]
    exactP: number
    flaggedBlocks: number
    postHoc: {
      omittedRounds: number
      omitPasses: number
      endpointPasses: number
      flagsByCell: Record<string, number>
      flagsByServer: Record<string, number>
    }
  }
  expanded: CloudExperiment
  defaultPair: CloudExperiment
}
