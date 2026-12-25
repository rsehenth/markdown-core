import { describe, expect, it, vi } from 'vitest'
import { settleSourceScroll } from '@/util/readingAnchor'
import { findMarkdownHeadingLine, scrollSourceEditorToLine } from '@/util/sourceModeToc'

// marktext #3580: in Source Code mode, clicking a TOC entry must scroll the
// CodeMirror editor to the heading's line. This resolves a TOC index to a line.
describe('findMarkdownHeadingLine', () => {
  const doc = [
    '# First', // 0
    '', // 1
    'text', // 2
    '', // 3
    '## Second', // 4
    '', // 5
    'Setext', // 6
    '------', // 7  (setext h2 underline for line 6)
    '', // 8
    '### Third', // 9
  ].join('\n')

  it('finds the line of the N-th heading (ATX + setext, in order)', () => {
    expect(findMarkdownHeadingLine(doc, 0)).toBe(0)
    expect(findMarkdownHeadingLine(doc, 1)).toBe(4)
    expect(findMarkdownHeadingLine(doc, 2)).toBe(6)
    expect(findMarkdownHeadingLine(doc, 3)).toBe(9)
  })

  it('returns -1 for an out-of-range index', () => {
    expect(findMarkdownHeadingLine(doc, 4)).toBe(-1)
    expect(findMarkdownHeadingLine(doc, -1)).toBe(-1)
  })

  it('ignores `#` and `---` inside fenced code blocks', () => {
    const fenced = [
      '# Real', // 0
      '', // 1
      '```', // 2
      '# not a heading', // 3
      'fake setext', // 4
      '---', // 5
      '```', // 6
      '', // 7
      '## AlsoReal', // 8
    ].join('\n')
    expect(findMarkdownHeadingLine(fenced, 0)).toBe(0)
    expect(findMarkdownHeadingLine(fenced, 1)).toBe(8)
  })
})

// marktext #3580 follow-up: clicking a TOC entry in Source Code mode must put the
// heading at the TOP of the viewport (not the bottom, as CodeMirror's minimal
// `scrollIntoView` did) and animate the scroll.
type SourceEditor = Parameters<typeof scrollSourceEditorToLine>[0]

describe('scrollSourceEditorToLine', () => {
  it('smooth-scrolls to the line and corrects an estimated height on landing, unless the user moves', () => {
    const scroller = document.createElement('div')
    const scrollTo = vi.fn(({ top }: { top: number }) => { scroller.scrollTop = top })
    scroller.scrollTo = scrollTo as unknown as typeof scroller.scrollTo
    const setCursor = vi.fn()
    let height = 480
    const editor = {
      setCursor,
      heightAtLine: vi.fn(() => height),
      getScrollerElement: () => scroller,
      scrollTo: (_x: null, y: number) => { scroller.scrollTop = y }
    } as unknown as SourceEditor

    scrollSourceEditorToLine(editor, 12)

    expect(setCursor).toHaveBeenCalledWith({ line: 12, ch: 0 }, undefined, { scroll: false })
    expect(editor.heightAtLine).toHaveBeenCalledWith(12, 'local')
    expect(scrollTo).toHaveBeenCalledWith({ top: 480, behavior: 'smooth' })

    height = 620
    scroller.dispatchEvent(new Event('scrollend'))
    expect(scroller.scrollTop).toBe(620)

    scrollSourceEditorToLine(editor, 12)
    document.dispatchEvent(new Event('wheel'))
    height = 700
    scroller.dispatchEvent(new Event('scrollend'))
    expect(scroller.scrollTop).toBe(620)
  })
})

describe('settleSourceScroll', () => {
  it('follows a target that moves while CodeMirror measures the lines it draws', () => {
    const scroller = document.createElement('div')
    // Estimated height of the lines above, then what drawing them reveals, step by step.
    const heights = [900, 960, 972]
    let drawn = 0
    const editor = {
      getScrollerElement: () => scroller,
      scrollTo: (_x: null, y: number) => {
        scroller.scrollTop = y
        drawn = Math.min(drawn + 1, heights.length - 1)
      }
    } as unknown as Parameters<typeof settleSourceScroll>[0]
    settleSourceScroll(editor, () => heights[drawn])
    expect(scroller.scrollTop).toBe(972)
  })

  it('stops when the target lies past the end of the document', () => {
    const scroller = document.createElement('div')
    const scrollTo = vi.fn(() => { scroller.scrollTop = 500 })
    settleSourceScroll(
      { getScrollerElement: () => scroller, scrollTo } as unknown as Parameters<typeof settleSourceScroll>[0],
      () => 800
    )
    expect(scroller.scrollTop).toBe(500)
    expect(scrollTo.mock.calls.length).toBeLessThan(10)
  })
})
