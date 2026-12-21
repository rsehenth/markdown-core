import { describe, expect, it, vi } from 'vitest'
import {
  copyDocumentMarkdown,
  documentMode,
  switchDocumentMode,
  type DocumentMode
} from '@/components/titleBar/documentActions'

const MARKDOWN = '# Título\n\n```js\n\tconst a = 1  \n```\n\n  indented · ç ✓\n'

describe('copy whole document', () => {
  it('flushes pending input first and writes the markdown untouched', async() => {
    let stored = 'stale'
    const writeText = vi.fn(async() => true)

    const ok = await copyDocumentMarkdown({
      flush: () => (stored = MARKDOWN),
      markdown: () => stored,
      crlf: () => false,
      writeText
    })

    expect(ok).toBe(true)
    expect(writeText).toHaveBeenCalledExactlyOnceWith(MARKDOWN)
  })

  it('restores CRLF for a CRLF document without doubling carriage returns', async() => {
    const writeText = vi.fn(async() => true)

    await copyDocumentMarkdown({
      flush: () => {},
      markdown: () => 'a\n\nb\r\n',
      crlf: () => true,
      writeText
    })

    expect(writeText).toHaveBeenCalledExactlyOnceWith('a\r\n\r\nb\r\n')
  })

  it.each([
    ['is refused', async() => false],
    ['rejects', async() => Promise.reject(new Error('busy'))]
  ])('reports failure when the clipboard write %s', async(_label, writeText) => {
    const ok = await copyDocumentMarkdown({ flush: () => {}, markdown: () => 'a', crlf: () => false, writeText })
    expect(ok).toBe(false)
  })
})

describe('view mode switching', () => {
  it('derives the mode, with reading taking precedence over source', () => {
    expect(documentMode(true, true)).toBe('read')
    expect(documentMode(false, true)).toBe('source')
    expect(documentMode(false, false)).toBe('edit')
  })

  const run = async(target: DocumentMode, readOnly: boolean, sourceCode: boolean) => {
    const state = { readOnly, sourceCode }
    await switchDocumentMode(target, {
      setReadOnly: async(value) => {
        state.readOnly = value
      },
      sourceCode: () => state.sourceCode,
      // Mirrors the store, which ignores the toggle while the tab is read-only.
      toggleSourceCode: () => {
        if (!state.readOnly) state.sourceCode = !state.sourceCode
      }
    })
    return documentMode(state.readOnly, state.sourceCode)
  }

  it('reaches every mode from every mode', async() => {
    const modes: DocumentMode[] = ['read', 'edit', 'source']
    for (const readOnly of [true, false]) {
      for (const sourceCode of [true, false]) {
        for (const target of modes) {
          expect(await run(target, readOnly, sourceCode)).toBe(target)
        }
      }
    }
  })
})
