import study from "../public/benchmarks-stress-18.json" with { type: "json" }

type Failures = Record<string, number | undefined>
const format = (n: number) => n.toLocaleString("en-US")
const failures = (codes: Failures) => Object.values(codes).reduce<number>((n, count) => n + (count ?? 0), 0)
const { blocks } = study.servers.vessel
const peak = blocks["256"]
const affected = peak.filter(row => failures(row.warmupFailures) > 0).length
const status502 = (codes: Failures) => codes["502"] ?? 0
const warm502 = peak.reduce((n, row) => n + status502(row.warmupFailures), 0)
const totalWarmups = study.warmup * study.rounds
const opening = study.openingPattern
const firstFailures = (size: number) => opening.launches
  .filter(run => run.groupSize === size).reduce((n, run) => n + run.first502, 0)
const laterFailures = opening.launches.reduce((n, run) => n + run.later502.reduce((a, b) => a + b, 0), 0)
const firstRequests = opening.rounds * opening.clients
const recovery = peak.reduce((n, row) => n + failures(row.recoveryFailures), 0)

const rows = study.levels.map(level => {
  const rounds = blocks[String(level) as keyof typeof blocks]
  const warm = rounds.reduce((n, r) => n + failures(r.warmupFailures), 0)
  const timed = rounds.reduce((n, r) => n + failures(r.timedFailures), 0)
  const values = rounds.map(r => r.p95Ms).sort((a, b) => a - b)
  const middle = values.length / 2
  const p95 = (values[middle - 1] + values[middle]) / 2
  return [String(level), format(warm), format(timed), p95.toFixed(2)]
})

export const stressSection = {
  id: "stress-18",
  title: "When 256 clients connect at once",
  text: [
    "In a separate macOS test, " + affected + " of " + study.rounds + " launches had warmup failures at 256 clients. " +
      "Vessel alpha.18 returned " + format(warm502) + " HTTP 502 responses in " + format(totalWarmups) +
      " warmup attempts (" + (100 * warm502 / totalWarmups).toFixed(1) + "%). All of them came on new connections. " +
      "The seven other framework configurations completed the same test without errors.",
    "We opened fresh connections at each client count. Each row covers " +
      format(totalWarmups) + " warmup attempts and " + format(study.timed * study.rounds) +
      " timed attempts, with no retries. The last column shows the median p95 across launches for successful timed requests.",
    "After each 256-client test we opened 32 fresh connections to check recovery. We counted " + format(recovery) +
      " failures in " + format(study.recovery * study.rounds) + " attempts. The load generator and server shared one Apple M4 Pro. " +
      "The [homepage comparison](#latest-results) used 32 clients in a Linux virtual machine.",
  ],
  comparison: {
    label: "Vessel alpha.18 on macOS by client count",
    headings: ["Clients", "Warmup failures", "Timed failures", "p95 (ms)"],
    rows,
  },
  after: "We repeated the connection check in " + opening.rounds + " pairs of fresh Vessel launches on the same Mac. " +
    "Opening all 256 connections at once produced " + format(firstFailures(256)) + " failures in " + format(firstRequests) +
    " first requests. Opening them in groups of 32 produced " + format(firstFailures(32)) + " failures in the same number of requests. " +
    "Both groups then sent seven waves of 256 concurrent requests, with " + format(laterFailures) + " failures in " +
    format(firstRequests * 2 * (opening.waves - 1)) + " attempts. This test does not establish a production connection limit.",
  download: { path: "/benchmarks-stress-18.json", label: "Download results for all 10 configurations (JSON)" },
}
