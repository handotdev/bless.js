// A trusted deploy-time choice. Never infer a public URL from a forwarded
// header supplied by an HTTP client.
export function publicOrigin(value) {
  if (value === undefined) return
  const invalid = () => new Error('BLESS_ORIGIN must be a single HTTP or HTTPS origin, such as https://records.example. Omit credentials, paths, queries and fragments.')
  if (!/^https?:\/\/[^/?#\\@\s]+\/?$/i.test(value)) throw invalid()
  try { return new URL(value).origin } catch { throw invalid() }
}

// Use the same authority grammar as the Blood listener. A configured public
// origin also fixes the application-visible Host, including the external port.
export function validAuthority(value) {
  if (typeof value !== 'string' || value.length > 260) return false
  const parts = /^(\[[0-9a-f:]+\]|[a-z0-9_.-]+)(?::(\d{1,5}))?$/i.exec(value)
  if (!parts || Number(parts[2]) > 65535) return false
  const name = parts[1]
  if (name.startsWith('[')) {
    try { return new URL('http://' + name).hostname.startsWith('[') } catch { return false }
  }
  const domain = name.endsWith('.') ? name.slice(0, -1) : name
  return domain.length <= 253 && domain.split('.').every(part =>
    part.length > 0 && part.length <= 63 && !part.startsWith('-') && !part.endsWith('-'))
}

export function transportOnly(name) {
  return name.startsWith('x-bless-') || name.startsWith('x-forwarded-') ||
    name === 'forwarded' || name === 'x-real-ip' || name === 'x-vessel-request-id' ||
    name === 'proxy-authorization' || name === 'proxy-authenticate' || name === 'proxy-connection'
}
