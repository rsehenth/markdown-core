export const safeExternalUrl = (input: unknown): string | null => {
  if (typeof input !== 'string' || input.length > 2048 || /[\s\p{Cc}]/u.test(input)) return null
  if (!/^(https?:\/\/|mailto:)/i.test(input)) return null
  const url = URL.parse(input)
  if (!url || url.username || url.password) return null
  if (url.protocol === 'mailto:') {
    // Compose a message to an address. Keep mail headers and body out of document links.
    return /^[^@/%?#]+@[^@/%?#]+$/.test(url.pathname) && !url.search && !url.hash ? url.href : null
  }
  return url.hostname ? url.href : null
}
