import type { SearchMatch } from '@/components/sideBar/types'

export const OPEN_SEARCH_PER_DOCUMENT_LIMIT = 1000
export const OPEN_SEARCH_TOTAL_LIMIT = 5000

export interface OpenSearchDocumentInput {
  id: string
  path: string
  name: string
  text: string
}

export interface OpenSearchDocumentResult {
  filePath: string
  documentId: string
  displayName: string
  matches: SearchMatch[]
}

export type OpenSearchError = 'invalidRegex' | 'matchesEmpty'

export interface OpenSearchOutcome {
  documents: OpenSearchDocumentResult[]
  cancelled: boolean
  limited: boolean
  error: OpenSearchError | null
}

export interface OpenSearchHandle {
  promise: Promise<OpenSearchOutcome>
  cancel(): void
}

export interface OpenSearchOptions {
  caseSensitive?: boolean
  wholeWord?: boolean
  useRegex?: boolean
  perDocumentLimit?: number
  totalLimit?: number
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const yieldToUi = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0)
  })

export const buildOpenSearchPattern = (
  query: string,
  options: OpenSearchOptions = {}
): { regex: RegExp } | { error: OpenSearchError } | null => {
  if (!query) return null
  const source = options.useRegex ? query : escapeRegExp(query)
  const grouped = options.wholeWord ? `\\b(?:${source})\\b` : source
  const flags = options.caseSensitive ? 'g' : 'gi'
  let regex: RegExp
  try {
    regex = new RegExp(grouped, flags)
  } catch {
    return { error: 'invalidRegex' }
  }
  const probe = new RegExp(regex.source, options.caseSensitive ? '' : 'i')
  if (probe.test('')) return { error: 'matchesEmpty' }
  return { regex }
}

/** Search the live text of open tabs only; yields between line chunks and can be cancelled. */
export const searchOpenDocuments = (
  inputs: readonly OpenSearchDocumentInput[],
  query: string,
  options: OpenSearchOptions = {}
): OpenSearchHandle => {
  const perDocumentLimit = options.perDocumentLimit ?? OPEN_SEARCH_PER_DOCUMENT_LIMIT
  const totalLimit = options.totalLimit ?? OPEN_SEARCH_TOTAL_LIMIT
  let cancelled = false
  const cancel = (): void => {
    cancelled = true
  }

  const pattern = buildOpenSearchPattern(query, options)
  if (!pattern) {
    return {
      promise: Promise.resolve({ documents: [], cancelled: false, limited: false, error: null }),
      cancel
    }
  }
  if ('error' in pattern) {
    return {
      promise: Promise.resolve({ documents: [], cancelled: false, limited: false, error: pattern.error }),
      cancel
    }
  }

  const regex = pattern.regex
  const promise = (async(): Promise<OpenSearchOutcome> => {
    const documents: OpenSearchDocumentResult[] = []
    let limited = false
    let total = 0

    for (const input of inputs) {
      if (cancelled || limited) break
      const source = input.text
      const matches: SearchMatch[] = []
      let line = 0
      let start = 0
      while (start < source.length) {
        if (cancelled || limited) break
        const newline = source.indexOf('\n', start)
        const end = newline === -1 ? source.length : newline
        const lineText = source.slice(start, end)
        regex.lastIndex = 0
        let match = regex.exec(lineText)
        while (match !== null) {
          if (match[0].length === 0) {
            regex.lastIndex = match.index + 1
          } else {
            matches.push({
              lineText,
              range: [
                [line, match.index],
                [line, match.index + match[0].length]
              ]
            })
            total += 1
            if (matches.length >= perDocumentLimit || total >= totalLimit) {
              limited = true
              break
            }
          }
          match = regex.exec(lineText)
        }
        if (limited || cancelled) break
        line += 1
        start = newline === -1 ? source.length : newline + 1
        // Yield periodically so large searches keep the interface responsive and cancellable.
        if (line % 200 === 0) {
          await yieldToUi()
        }
      }
      if (matches.length) {
        documents.push({
          filePath: input.path,
          documentId: input.id,
          displayName: input.name,
          matches
        })
      }
      if (cancelled || limited) break
      await yieldToUi()
    }
    return { documents, cancelled, limited, error: null }
  })()

  return { promise, cancel }
}
