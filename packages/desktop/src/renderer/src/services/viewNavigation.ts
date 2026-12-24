/**
 * DOM-facing navigation helpers shared by history, bookmarks, Go to Line and search results.
 * Coordinates with WindowSession through a single pending navigation for tab switches.
 */
import type CodeMirror from 'codemirror'
import type { ReadingAnchor, SourcePosition, SourceSelection } from '@shared/types/files'
import {
  captureRenderedPosition,
  captureSourcePosition,
  resolveRenderedAnchor,
  resolveSourceAnchor,
  sourceScrollTopForLine,
  type SourceAnchorEditor
} from '@/util/readingAnchor'
import { documentViewChanged, getRenderedEngine } from './documentViewState'

const sourceContainer = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.source-code')

const sourceEditor = (container: HTMLElement): CodeMirror.Editor | null => {
  const wrapper = container.querySelector<HTMLElement>('.CodeMirror') as
    | (HTMLElement & { CodeMirror?: CodeMirror.Editor })
    | null
  return wrapper?.CodeMirror ?? null
}

const activeSource = (): { container: HTMLElement; editor: CodeMirror.Editor } | null => {
  const container = sourceContainer()
  if (!container || container.clientHeight <= 0) return null
  const editor = sourceEditor(container)
  if (!editor) return null
  return { container, editor }
}

const activeRenderedContainer = (): HTMLElement | null => {
  if (activeSource()) return null
  const container = document.querySelector<HTMLElement>('.editor-component')
  if (!container || !container.isConnected || container.clientHeight <= 0) return null
  return container
}

const sourceAnchorEditor = (editor: CodeMirror.Editor): SourceAnchorEditor =>
  editor as unknown as SourceAnchorEditor

const clampScroll = (container: HTMLElement, value: number): number => {
  const maximum = Math.max(0, container.scrollHeight - container.clientHeight)
  return Math.min(maximum, Math.max(0, Number.isFinite(value) ? value : 0))
}

export interface ActivePositionInfo {
  anchor: ReadingAnchor
  headingText?: string
  blockText?: string
  blockIndex?: number
  sourceLine?: number
}

/** Position of the visible viewport top, used for bookmarks and history. */
export const captureActivePosition = (): ActivePositionInfo | null => {
  const source = activeSource()
  if (source) {
    const captured = captureSourcePosition(source.container, sourceAnchorEditor(source.editor))
    if (!captured) return null
    return { anchor: captured.anchor, sourceLine: captured.line }
  }
  const container = activeRenderedContainer()
  if (!container) return null
  const captured = captureRenderedPosition(container)
  if (!captured) return null
  return {
    anchor: captured.anchor,
    headingText: captured.headingText,
    blockText: captured.blockText,
    blockIndex: captured.blockIndex
  }
}

export const getSourceEditorInfo = (): { lineCount: number; currentLine: number } | null => {
  const source = activeSource()
  if (!source) return null
  const lineCount = source.editor.lineCount()
  if (lineCount <= 0) return null
  return { lineCount, currentLine: source.editor.getCursor().line + 1 }
}

const clampPosition = (
  editor: CodeMirror.Editor,
  value: SourcePosition
): SourcePosition => {
  const lineCount = editor.lineCount()
  if (lineCount <= 0) return { line: 0, ch: 0 }
  const line = Math.min(Math.max(0, Math.floor(value.line)), lineCount - 1)
  const length = editor.getLine(line)?.length ?? 0
  return {
    line,
    ch: Math.min(length, Math.max(0, Math.floor(value.ch)))
  }
}

const renderedBlockForCursor = (
  container: HTMLElement,
  engine: ReturnType<typeof getRenderedEngine>
): HTMLElement | null => {
  if (!engine) return null
  const state = engine.getSelectionState()
  if (state?.kind !== 'text') return null
  const index = state.anchor.path[0]
  if (typeof index !== 'number') return null
  const blocks = container.querySelectorAll<HTMLElement>('.mu-container > *')
  return blocks[index] ?? null
}

const scrollRenderedRangeIntoView = (
  container: HTMLElement,
  engine: ReturnType<typeof getRenderedEngine>,
  targetLine: number
): void => {
  const containerRect = container.getBoundingClientRect()
  const selection = window.getSelection()
  if (selection?.rangeCount) {
    const range = selection.getRangeAt(0)
    if (container.contains(range.startContainer)) {
      const rect = range.getBoundingClientRect()
      if (rect.height > 0 || rect.width > 0) {
        const desired = Math.min(120, container.clientHeight * 0.25)
        const delta = rect.top - containerRect.top - desired
        container.scrollTop = clampScroll(container, container.scrollTop + delta)
        return
      }
    }
  }
  const block = renderedBlockForCursor(container, engine)
  if (!block) {
    container.scrollTop = clampScroll(
      container,
      (targetLine / 20) * container.scrollHeight
    )
    return
  }
  if (block.getClientRects().length === 0) engine?.revealElement(block)
  const rect = block.getBoundingClientRect()
  const desired = Math.min(160, container.clientHeight * 0.25)
  container.scrollTop = clampScroll(
    container,
    container.scrollTop + rect.top - containerRect.top - desired
  )
}

const applyRange = (range: SourceSelection, documentId?: string, focusEditor = false): boolean => {
  const source = activeSource()
  if (source) {
    const anchor = clampPosition(source.editor, range.anchor)
    const focus = clampPosition(source.editor, range.focus)
    source.editor.setSelection(anchor, focus, { scroll: false })
    if (focusEditor) source.editor.focus()
    const top = sourceScrollTopForLine(
      source.container,
      sourceAnchorEditor(source.editor),
      anchor.line,
      80
    )
    if (top !== null) source.container.scrollTop = top
    documentViewChanged()
    return true
  }
  const container = activeRenderedContainer()
  if (!container) return false
  const engine = getRenderedEngine(documentId ?? null)
  const cursor = {
    anchor: { line: Math.max(0, Math.floor(range.anchor.line)), ch: Math.max(0, Math.floor(range.anchor.ch)) },
    focus: { line: Math.max(0, Math.floor(range.focus.line)), ch: Math.max(0, Math.floor(range.focus.ch)) }
  }
  if (engine && engine.setCursorByOffset(cursor)) {
    scrollRenderedRangeIntoView(container, engine, range.anchor.line)
    if (focusEditor) container.focus()
    documentViewChanged()
    return true
  }
  return false
}

const applyAnchor = (anchor: ReadingAnchor, documentId?: string): boolean => {
  const source = activeSource()
  if (source) {
    let top: number | null = null
    if (anchor.kind === 'source') {
      top = resolveSourceAnchor(source.container, sourceAnchorEditor(source.editor), anchor)
    }
    if (top === null) top = clampScroll(source.container, anchor.scrollTopPx)
    source.container.scrollTop = top
    documentViewChanged()
    return true
  }
  const container = activeRenderedContainer()
  if (!container) return false
  let top: number | null = null
  if (anchor.kind === 'rendered') {
    const engine = getRenderedEngine(documentId ?? null)
    const resolved = resolveRenderedAnchor(
      container,
      anchor,
      engine?.revealElement?.bind(engine)
    )
    if (resolved) top = resolved.scrollTop
  }
  if (top === null) top = clampScroll(container, anchor.scrollTopPx)
  container.scrollTop = top
  documentViewChanged()
  return true
}

export type NavigationTarget =
  | { kind: 'anchor'; anchor: ReadingAnchor }
  | { kind: 'range'; range: SourceSelection }

export const applyNavigationTarget = (
  target: NavigationTarget,
  documentId?: string,
  focusEditor = false
): boolean => {
  if (target.kind === 'range') return applyRange(target.range, documentId, focusEditor)
  return applyAnchor(target.anchor, documentId)
}

/** Jump to a 1-based logical line in the active source or text editor. */
export const goToSourceLine = (lineNumber: number, documentId?: string): number | null => {
  const source = activeSource()
  if (!source) return null
  const lineCount = source.editor.lineCount()
  if (lineCount <= 0) return null
  const line = Math.min(lineCount, Math.max(1, Math.floor(lineNumber)))
  const zeroBased = line - 1
  const applied = applyRange(
    { anchor: { line: zeroBased, ch: 0 }, focus: { line: zeroBased, ch: 0 } },
    documentId,
    true
  )
  return applied ? line : null
}

let pendingNavigation: { tabId: string; target: NavigationTarget } | null = null

export const setPendingNavigation = (tabId: string, target: NavigationTarget): void => {
  pendingNavigation = { tabId, target }
}

export const takePendingNavigation = (tabId: string): NavigationTarget | null => {
  if (!pendingNavigation || pendingNavigation.tabId !== tabId) return null
  const target = pendingNavigation.target
  pendingNavigation = null
  return target
}

export const clearPendingNavigation = (): void => {
  pendingNavigation = null
}

export const applyPendingNavigation = (tabId: string): boolean => {
  const target = takePendingNavigation(tabId)
  if (!target) return false
  return applyNavigationTarget(target, tabId)
}
