/**
 * A link as typed («tienda.com/x») made into a full https address, or null when it is not a
 * web address at all. Only http(s): a link here is only ever opened in a new tab.
 */
export function normaliseUrl(raw: string): string | null {
  const text = raw.trim()
  if (!text) return null
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`
  try {
    const u = new URL(withScheme)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (!u.hostname.includes('.')) return null
    return u.toString()
  } catch {
    return null
  }
}

/** The host of a link without «www.», to show it short. */
export const hostOf = (url: string) => new URL(url).hostname.replace(/^www\./, '')
