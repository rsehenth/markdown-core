export interface MarkdownHeadingSection {
  index: number
  line: number
  level: number
  title: string
  // Exclusive end line: the next equal-or-higher heading, or the document end.
  endLine: number
}

const frontMatterEnd = (lines: string[]): number => {
  const first = lines[0]?.trim() ?? ''
  if (!/^(---|\+\+\+|;;;)$/.test(first)) return 0
  for (let index = 1; index < lines.length; index++) {
    if (lines[index].trim() === first) return index + 1
  }
  return 0
}

const atxTitle = (line: string): string =>
  line
    .replace(/^ {0,3}#{1,6}[ \t]*/, '')
    .replace(/[ \t]+#+[ \t]*$/, '')
    .trim()

/** Top-level ATX and Setext headings with their section boundaries, skipping code fences. */
export const parseMarkdownHeadings = (markdown: string): MarkdownHeadingSection[] => {
  const lines = markdown.split('\n')
  const headings: Omit<MarkdownHeadingSection, 'index' | 'endLine'>[] = []
  const start = frontMatterEnd(lines)
  let fence: { marker: string; length: number } | null = null

  for (let index = start; index < lines.length; index++) {
    const line = lines[index]

    if (fence) {
      const close = line.match(/^ {0,3}(`{3,}|~{3,})[ \t]*$/)
      if (close && close[1][0] === fence.marker && close[1].length >= fence.length) fence = null
      continue
    }

    const open = line.match(/^ {0,3}(`{3,}|~{3,})/)
    if (open) {
      fence = { marker: open[1][0], length: open[1].length }
      continue
    }

    const atx = line.match(/^ {0,3}(#{1,6})(?:[ \t]+|$)/)
    if (atx) {
      headings.push({ line: index, level: atx[1].length, title: atxTitle(line) })
      continue
    }

    const next = lines[index + 1]
    if (
      line.trim() !== '' &&
      next !== undefined &&
      /^ {0,3}(?:=+|-+)[ \t]*$/.test(next)
    ) {
      const level = next.trim().startsWith('=') ? 1 : 2
      headings.push({ line: index, level, title: line.trim() })
      index += 1
    }
  }

  return headings.map((heading, index) => {
    let endLine = lines.length
    for (let later = index + 1; later < headings.length; later++) {
      if (headings[later].level <= heading.level) {
        endLine = headings[later].line
        break
      }
    }
    return { ...heading, index, endLine }
  })
}

export const getMarkdownHeadingLines = (markdown: string): number[] =>
  parseMarkdownHeadings(markdown).map((heading) => heading.line)

/** Raw Markdown of one heading and everything under it, without trailing separator blanks. */
export const extractMarkdownSection = (markdown: string, headingIndex: number): string | null => {
  if (!Number.isInteger(headingIndex) || headingIndex < 0) return null
  const section = parseMarkdownHeadings(markdown)[headingIndex]
  if (!section) return null
  const lines = markdown.split('\n')
  let end = section.endLine
  while (end > section.line && lines[end - 1].trim() === '') end -= 1
  return `${lines.slice(section.line, end).join('\n')}\n`
}
