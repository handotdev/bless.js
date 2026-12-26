// Newest first. These are snapshots of specific studies, not a release ranking.
export const studies = [
  {
    path: "/benchmarks/alpha-15",
    version: "0.2.0-alpha.15",
    date: "2026-12-25",
    title: "Alpha 15 benchmarks",
    topic: "From server to browser",
    hint: "Compare 30 server pairs on AWS and Google Cloud, then explore local tests of a catalog, a signed-in shop and development tools.",
    download: "/studies/alpha-15.json",
    cloudDownload: "/studies/alpha-15-cloud.json",
  },
  {
    path: "/benchmarks/alpha-13",
    version: "0.2.0-alpha.13",
    date: "2026-12-25",
    title: "Alpha 13 benchmarks",
    topic: "The cost of a Save button",
    hint: "See what a native form sends to the browser and how that changes when you add a React counter.",
    download: "/studies/alpha-13.json",
  },
  {
    path: "/benchmarks/alpha-6",
    version: "0.2.0-alpha.6",
    date: "2026-12-24",
    title: "Alpha 6 benchmarks",
    topic: "Two ways to serve React",
    hint: "Compare Vessel’s standalone and default servers on fresh HTML, JSON and static files, then follow a visit through the first click.",
    download: "/studies/alpha-6.json",
  },
]

export function studyDate(date: string) {
  return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(date))
}
