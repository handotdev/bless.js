// A trusted deploy-time choice. Keep both canonical strings so renderers
// never have to split the origin or infer it from forwarding headers.
export function requestOrigin(value) {
  if (value === undefined) return
  // The original value may contain credentials. Never echo it on failure.
  const invalid = hint => new Error('BLESS_ORIGIN must be a single HTTP or HTTPS origin. ' +
    hint + ' Use a value like https://records.example:8443.')
  if (!/^https?:\/\//i.test(value)) throw invalid('Include the public protocol and host.')
  if (!/^https?:\/\/[^/?#\\@\s]+\/?$/i.test(value))
    throw invalid('Omit credentials, paths, queries, fragments and spaces.')
  try {
    const { origin, host } = new URL(value)
    return { origin, host }
  } catch { throw invalid('Check the public hostname and port.') }
}

export function publicOrigin(value) {
  return requestOrigin(value)?.origin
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
    name === 'forwarded' || name === 'x-real-ip' || name === 'x-vessel-request-id' || name === 'x-vessel-build' ||
    name === 'proxy-authorization' || name === 'proxy-authenticate' || name === 'proxy-connection'
}
