import type CodeMirror from 'codemirror'
import { getMarkdownHeadingLines } from './markdownSections'
import { settleSourceScroll } from './readingAnchor'

export { getMarkdownHeadingLines }

type ISourceEditor = Pick<CodeMirror.Editor, 'setCursor' | 'heightAtLine' | 'getScrollerElement' | 'scrollTo'>

/**
 * Scroll the Source Code editor so `line` sits at the TOP of the viewport, animated.
 * CodeMirror's `scrollIntoView` only moves the minimum, leaving a heading at the bottom
 * edge, so the scroller is moved to the line's own Y. `setCursor` gets `scroll: false`
 * so its caret-into-view scroll does not fight the animation.
 */
export function scrollSourceEditorToLine(editor: ISourceEditor, line: number): void {
  // `ch` is a positional filler: CodeMirror ignores it when `pos` is an object.
  editor.setCursor({ line, ch: 0 }, undefined, { scroll: false })

  const scroller = editor.getScrollerElement()
  const target = (): number => editor.heightAtLine(line, 'local')
  // Wrapped lines not drawn yet have estimated heights, so correct the landing once they
  // are measured, unless the user has moved on.
  const settled = new AbortController()
  const { signal } = settled
  scroller.addEventListener('scrollend', () => {
    settled.abort()
    settleSourceScroll(editor, target)
  }, { signal })
  for (const input of ['wheel', 'pointerdown', 'keydown'])
    document.addEventListener(input, () => settled.abort(), { signal, capture: true, passive: true })

  scroller.scrollTo({ top: target(), behavior: 'smooth' })
}

/**
 * Find the 0-based line number of the `headingIndex`-th markdown heading
 * (ATX `# foo` or setext `foo\n===`) in document order, skipping fenced code
 * blocks. Returns -1 when not found.
 *
 * Used by Source Code mode to resolve a TOC entry (whose order matches the
 * document heading order muya builds the TOC from) to a CodeMirror line.
 */
export function findMarkdownHeadingLine(markdown: string, headingIndex: number): number {
  return getMarkdownHeadingLines(markdown)[headingIndex] ?? -1
}
