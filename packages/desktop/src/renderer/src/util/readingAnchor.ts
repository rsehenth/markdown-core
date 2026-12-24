import type {
  RenderedAnchorHeading,
  RenderedReadingAnchor,
  SourceReadingAnchor
} from '@shared/types/files'

// Short fingerprints keep anchored positions meaningful without storing document text.
const TEXT_LIMIT = 160
const LABEL_LIMIT = 100
const UI_TEXT_SELECTOR = [
  '.mu-line-numbers-rows',
  '.mu-code-copy',
  '.mu-fold-toggle',
  '.mu-copy-header-link',
  '.mu-language-input',
  '.mu-icon',
  'button'
].join(', ')

export interface TextFingerprint {
  hash: number
  length: number
}

const normalizeText = (text: string): string => text.replace(/\s+/g, ' ').trim()

/** Stable 32-bit FNV-1a hash of the normalised prefix; enough to recognise a block. */
export const fingerprintText = (text: string): TextFingerprint => {
  const normalized = normalizeText(text).slice(0, TEXT_LIMIT)
  let hash = 0x811c9dc5
  for (let index = 0; index < normalized.length; index++) {
    hash ^= normalized.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193)
  }
  return { hash: hash >>> 0, length: normalized.length }
}

const clamp = (value: number, minimum: number, maximum: number): number =>
  Math.min(maximum, Math.max(minimum, value))

const nonnegative = (value: number): number => (Number.isFinite(value) ? Math.max(0, value) : 0)
const relativeValue = (value: number): number =>
  Number.isFinite(value) ? clamp(value, -100, 100) : 0

const contentText = (element: Element): string => {
  const document = element.ownerDocument
  if (!document || typeof document.createTreeWalker !== 'function') return element.textContent ?? ''
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
  let text = ''
  let node = walker.nextNode() as Text | null
  while (node) {
    const parent = node.parentElement
    if (!parent || !parent.closest(UI_TEXT_SELECTOR)) text += node.data
    node = walker.nextNode() as Text | null
  }
  return text
}

const shortLabel = (text: string, limit = LABEL_LIMIT): string => {
  const normalized = normalizeText(text)
  return normalized.length > limit ? `${normalized.slice(0, limit)}…` : normalized
}

const isHeadingElement = (element: Element): boolean => /^H[1-6]$/.test(element.tagName)
const headingLevel = (element: Element): number => Number(element.tagName.slice(1))

// Headings keep their ATX/Setext prefix in the editable DOM; labels and hashes use the visible title.
const headingTitle = (element: Element): string =>
  contentText(element)
    .replace(/^ {0,3}#{1,6}[ \t]*/, '')
    .replace(/[ \t]+#+[ \t]*$/, '')
    .trim()

const blockContentText = (element: Element): string =>
  isHeadingElement(element) ? headingTitle(element) : contentText(element)

const blockSignature = (element: Element): string => {
  if (isHeadingElement(element)) return `heading-${headingLevel(element)}`
  if (element.matches('pre.mu-code-block')) return 'code'
  if (element.matches('figure.mu-table, .mu-table')) return 'table'
  if (element.matches('blockquote')) return 'quote'
  if (element.matches('ul, ol')) return 'list'
  if (element.matches('pre.mu-html-block, .mu-html-block')) return 'html'
  if (element.matches('.mu-math-block, .mu-multiplemath')) return 'math'
  if (element.matches('.mu-diagram-block')) return 'diagram'
  if (element.matches('hr')) return 'hr'
  if (element.matches('pre.mu-front-matter, .mu-front-matter')) return 'frontmatter'
  return element.tagName.toLowerCase()
}

const topBlocks = (container: HTMLElement): HTMLElement[] =>
  [...container.querySelectorAll<HTMLElement>('.mu-container > *')]

interface HeadingMeta {
  blockIndex: number
  index: number
  level: number
  fingerprint: TextFingerprint
  occurrence: number
}

const headingMetas = (blocks: HTMLElement[]): HeadingMeta[] => {
  const occurrences = new Map<string, number>()
  const result: HeadingMeta[] = []
  const order = blocks.length
  for (let blockIndex = 0; blockIndex < order; blockIndex++) {
    const block = blocks[blockIndex]
    if (!isHeadingElement(block)) continue
    const level = headingLevel(block)
    const fingerprint = fingerprintText(headingTitle(block))
    const key = `${level}:${fingerprint.hash}:${fingerprint.length}`
    const occurrence = occurrences.get(key) ?? 0
    occurrences.set(key, occurrence + 1)
    result.push({
      blockIndex,
      index: result.length,
      level,
      fingerprint,
      occurrence
    })
  }
  return result
}

const headingRecord = (heading: HeadingMeta): RenderedAnchorHeading => ({
  index: heading.index,
  level: heading.level,
  textHash: heading.fingerprint.hash,
  textLength: heading.fingerprint.length,
  occurrence: heading.occurrence
})

const blocksMatch = (element: Element, anchor: RenderedReadingAnchor): boolean => {
  if (anchor.blockTextLength > 0) {
    const fingerprint = fingerprintText(blockContentText(element))
    return fingerprint.hash === anchor.blockTextHash && fingerprint.length === anchor.blockTextLength
  }
  return blockSignature(element) === anchor.blockTag
}

const blockRectHeight = (element: Element): number => {
  const rect = element.getBoundingClientRect()
  return Number.isFinite(rect.height) ? rect.height : 0
}

const sectionEndIndex = (blocks: HTMLElement[], startIndex: number, level: number): number => {
  for (let index = startIndex + 1; index < blocks.length; index++) {
    const block = blocks[index]
    if (isHeadingElement(block) && headingLevel(block) <= level) return index
  }
  return blocks.length
}

const findHeadingIndex = (
  headings: HeadingMeta[],
  wanted: RenderedAnchorHeading
): number => {
  const exact = headings.find(
    (entry) =>
      entry.level === wanted.level &&
      entry.fingerprint.hash === wanted.textHash &&
      entry.fingerprint.length === wanted.textLength &&
      entry.occurrence === wanted.occurrence
  )
  if (exact) return exact.blockIndex
  // A renamed heading keeps its place; the target block still has to match below.
  const byOrder = headings[wanted.index]
  if (byOrder && byOrder.level === wanted.level) return byOrder.blockIndex
  return -1
}

export interface RenderedPositionInfo {
  anchor: RenderedReadingAnchor
  headingText: string
  blockText: string
  blockIndex: number
}

export const captureRenderedPosition = (container: HTMLElement): RenderedPositionInfo | null => {
  if (!container.isConnected || container.clientHeight <= 0) return null
  const blocks = topBlocks(container)
  if (blocks.length === 0) return null

  const containerRect = container.getBoundingClientRect()
  const containerTop = containerRect.top
  let targetIndex = -1
  for (let index = 0; index < blocks.length; index++) {
    const rect = blocks[index].getBoundingClientRect()
    if (rect.height > 0 && rect.bottom > containerTop) {
      targetIndex = index
      break
    }
  }
  if (targetIndex < 0) return null

  const target = blocks[targetIndex]
  const targetRect = target.getBoundingClientRect()
  const headings = headingMetas(blocks)
  let preceding: HeadingMeta | null = null
  for (const heading of headings) {
    if (heading.blockIndex <= targetIndex) preceding = heading
    else break
  }

  const targetFingerprint = fingerprintText(blockContentText(target))
  const headingText = preceding ? shortLabel(headingTitle(blocks[preceding.blockIndex])) : ''
  const blockText = shortLabel(blockContentText(target), 80)
  const offsetTop = containerTop - targetRect.top
  const anchor: RenderedReadingAnchor = {
    kind: 'rendered',
    heading: preceding ? headingRecord(preceding) : null,
    blockTag: blockSignature(target),
    blockTextHash: targetFingerprint.hash,
    blockTextLength: targetFingerprint.length,
    blockOffset: preceding ? targetIndex - preceding.blockIndex : targetIndex,
    relativeOffset: targetRect.height > 0 ? relativeValue(offsetTop / targetRect.height) : 0,
    scrollTopPx: nonnegative(container.scrollTop)
  }
  return { anchor, headingText, blockText, blockIndex: targetIndex }
}

export interface RenderedResolution {
  scrollTop: number
  element: HTMLElement
}

export const resolveRenderedAnchor = (
  container: HTMLElement,
  anchor: RenderedReadingAnchor,
  revealElement?: (element: Element) => void
): RenderedResolution | null => {
  if (!container.isConnected || container.clientHeight <= 0) return null
  const blocks = topBlocks(container)
  if (blocks.length === 0) return null
  const headings = headingMetas(blocks)

  let targetIndex = -1
  let rangeStart = 0
  let rangeEnd = blocks.length
  if (anchor.heading) {
    const headingBlockIndex = findHeadingIndex(headings, anchor.heading)
    if (headingBlockIndex >= 0) {
      rangeStart = headingBlockIndex
      rangeEnd = sectionEndIndex(blocks, headingBlockIndex, anchor.heading.level)
      const expected = headingBlockIndex + anchor.blockOffset
      if (expected >= rangeStart && expected < rangeEnd && blocksMatch(blocks[expected], anchor)) {
        targetIndex = expected
      }
    }
  } else {
    const expected = anchor.blockOffset
    if (expected >= 0 && expected < blocks.length && blocksMatch(blocks[expected], anchor)) {
      targetIndex = expected
    }
  }

  if (targetIndex < 0) {
    for (let index = rangeStart; index < rangeEnd; index++) {
      if (blocksMatch(blocks[index], anchor)) {
        targetIndex = index
        break
      }
    }
  }
  if (targetIndex < 0) return null

  const element = blocks[targetIndex]
  if (blockRectHeight(element) <= 0 && revealElement) {
    revealElement(element)
  }
  const rect = element.getBoundingClientRect()
  if (rect.height <= 0) return null

  const containerRect = container.getBoundingClientRect()
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight)
  const raw =
    container.scrollTop + (rect.top - containerRect.top) + relativeValue(anchor.relativeOffset) * rect.height
  return { scrollTop: clamp(raw, 0, maxScroll), element }
}

export interface SourceAnchorEditor {
  getWrapperElement(): HTMLElement
  lineCount(): number
  lineAtHeight(height: number, mode?: 'window' | 'local' | 'page'): number
  heightAtLine(line: number, mode?: 'window' | 'local' | 'page'): number
  defaultTextHeight?: () => number
}

const sourceGeometry = (
  container: HTMLElement,
  editor: SourceAnchorEditor
): { wrapperTop: number; containerTop: number; offsetTop: number } | null => {
  if (!container.isConnected || container.clientHeight <= 0) return null
  const wrapper = editor.getWrapperElement()
  if (!wrapper?.isConnected) return null
  const containerRect = container.getBoundingClientRect()
  const wrapperRect = wrapper.getBoundingClientRect()
  if (containerRect.height <= 0 || wrapperRect.height <= 0) return null
  return {
    wrapperTop: wrapperRect.top,
    containerTop: containerRect.top,
    // Content-space top of the CodeMirror wrapper inside the scroll container.
    offsetTop: nonnegative(wrapperRect.top - containerRect.top + container.scrollTop)
  }
}

const lineHeightAt = (editor: SourceAnchorEditor, line: number, lineCount: number): number => {
  const lineTop = nonnegative(editor.heightAtLine(line, 'local'))
  if (line + 1 < lineCount) {
    const nextTop = nonnegative(editor.heightAtLine(line + 1, 'local'))
    if (nextTop > lineTop) return nextTop - lineTop
  }
  const fallback = editor.defaultTextHeight?.()
  return typeof fallback === 'number' && fallback > 0 ? fallback : 0
}

export interface SourcePositionInfo {
  anchor: SourceReadingAnchor
  line: number
}

export const captureSourcePosition = (
  container: HTMLElement,
  editor: SourceAnchorEditor
): SourcePositionInfo | null => {
  const geometry = sourceGeometry(container, editor)
  if (!geometry) return null
  const lineCount = editor.lineCount()
  if (lineCount <= 0) return null
  const line = clamp(editor.lineAtHeight(geometry.containerTop + 1, 'window'), 0, lineCount - 1)
  const lineTop = nonnegative(editor.heightAtLine(line, 'local'))
  const height = lineHeightAt(editor, line, lineCount)
  const localTop = geometry.containerTop - geometry.wrapperTop
  const relativeOffset = height > 0 ? relativeValue((localTop - lineTop) / height) : 0
  const anchor: SourceReadingAnchor = {
    kind: 'source',
    line,
    relativeOffset,
    scrollTopPx: nonnegative(container.scrollTop)
  }
  return { anchor, line }
}

export const resolveSourceAnchor = (
  container: HTMLElement,
  editor: SourceAnchorEditor,
  anchor: SourceReadingAnchor
): number | null => {
  const geometry = sourceGeometry(container, editor)
  if (!geometry) return null
  const lineCount = editor.lineCount()
  if (lineCount <= 0) return null
  const line = clamp(anchor.line, 0, lineCount - 1)
  const lineTop = nonnegative(editor.heightAtLine(line, 'local'))
  const height = lineHeightAt(editor, line, lineCount)
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight)
  const target = geometry.offsetTop + lineTop + relativeValue(anchor.relativeOffset) * height
  return clamp(target, 0, maxScroll)
}

/** Scroll top that places a logical source line near the top of the container. */
export const sourceScrollTopForLine = (
  container: HTMLElement,
  editor: SourceAnchorEditor,
  line: number,
  marginPx = 24
): number | null => {
  const geometry = sourceGeometry(container, editor)
  if (!geometry) return null
  const lineCount = editor.lineCount()
  if (lineCount <= 0) return null
  const clamped = clamp(line, 0, lineCount - 1)
  const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight)
  const target = geometry.offsetTop + nonnegative(editor.heightAtLine(clamped, 'local')) - marginPx
  return clamp(target, 0, maxScroll)
}
