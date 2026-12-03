/** Remote credentials require TLS; plain HTTP is only allowed for loopback model servers. */
export function cleanProviderURL(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 2048) return null
  try {
    const u = new URL(raw.trim())
    if (u.username || u.password || u.search || u.hash) return null
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)
    if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null
    u.pathname = u.pathname.replace(/\/+$/, '').replace(/\/chat\/completions$/, '')
    return u.toString().replace(/\/+$/, '')
  } catch {
    return null
  }
}
