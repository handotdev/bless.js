import { siteOrigin } from "./contents"

type Config = { token: string; host: string }
type PostHog = { init(token: string, options: Record<string, unknown>): void }
type PostHogEvent = { properties?: { $pathname?: string } }

// The docs share a document across navigations. Load the SDK once, on the first home visit.
export function startLandingAnalytics(config: Config | null) {
  if (!config || location.origin !== siteOrigin || location.pathname !== "/") return
  if (navigator.doNotTrack === "1" || ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)) return
  if (document.getElementById("vessel-posthog")) return

  const script = document.createElement("script")
  script.id = "vessel-posthog"
  script.async = true
  script.crossOrigin = "anonymous"
  script.src = config.host.replace(".i.posthog.com", "-assets.i.posthog.com") + "/static/array.js"
  script.onerror = () => script.remove()
  script.onload = () => {
    const { posthog } = window as Window & { posthog?: PostHog }
    posthog?.init(config.token, {
      api_host: config.host,
      defaults: "2026-08-30",
      capture_pageview: "history_change",
      capture_pageleave: true,
      autocapture: { dom_event_allowlist: ["click"], element_allowlist: ["a", "button"] },
      persistence: "sessionStorage",
      person_profiles: "never",
      disable_session_recording: true,
      disable_surveys: true,
      capture_heatmaps: false,
      capture_exceptions: false,
      before_send(event: PostHogEvent | null) {
        return (event?.properties?.$pathname ?? location.pathname) === "/" ? event : null
      },
    })
  }
  document.head.append(script)
}
