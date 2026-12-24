// Source mode has no block tree: find where a heading can go without splitting the
// block at the cursor (paragraph, list, table, fenced code or front matter).
export const headingInsertion = (lines: string[], cursor: number): { line: number; blank: boolean } => {
  let fence = lines[0] === '---' ? '---' : ''
  for (let i = 0; i < lines.length; i++) {
    const text = lines[i]!
    if (fence === '---') {
      if (i > 0 && (text === '---' || text === '...')) fence = ''
    } else {
      const marker = /^ {0,3}(`{3,}|~{3,})/.exec(text)?.[1]
      if (marker && !fence) fence = marker
      else if (marker?.startsWith(fence) && text.trim() === marker) fence = ''
    }
    if (i < cursor || fence) continue
    if (i === cursor && !text.trim()) return { line: i, blank: true }
    if (!lines[i + 1]?.trim()) return { line: i, blank: false }
  }
  return { line: lines.length - 1, blank: false }
}
