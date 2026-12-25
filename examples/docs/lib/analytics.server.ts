// Only the public project token and ingestion host may reach the rendered page.
export function landingAnalytics(env = process.env) {
  if (env.VERCEL_ENV !== "production") return null
  const token = env.PUBLIC_POSTHOG_PROJECT_TOKEN
  const host = env.PUBLIC_POSTHOG_HOST
  if (!token && !host) return null
  if (!token || !/^phc_[\w-]+$/.test(token) || !host || !/^https:\/\/(us|eu)\.i\.posthog\.com$/.test(host)) {
    throw new Error("Set a public PostHog project token and its matching ingestion host for the Vessel landing page.")
  }
  return { token, host }
}
