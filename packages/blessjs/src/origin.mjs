// A trusted deploy-time choice. Never infer a public URL from a forwarded
// header supplied by an HTTP client.
export function publicOrigin(value) {
  if (value === undefined) return
  const invalid = () => new Error('BLESS_ORIGIN must be a single HTTP or HTTPS origin, such as https://records.example. Omit credentials, paths, queries and fragments.')
  if (!/^https?:\/\/[^/?#\\@\s]+\/?$/i.test(value)) throw invalid()
  try { return new URL(value).origin } catch { throw invalid() }
}
