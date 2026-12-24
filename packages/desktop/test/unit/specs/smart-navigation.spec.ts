// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  captureRenderedPosition,
  captureSourcePosition,
  fingerprintText,
  resolveRenderedAnchor,
  resolveSourceAnchor
} from '@/util/readingAnchor'
import {
  BOOKMARKS_DOCUMENT_LIMIT,
  BOOKMARKS_KEY,
  BOOKMARKS_PER_DOCUMENT_LIMIT,
  addBookmark,
  forgetBookmarks,
  listBookmarks,
  relocateBookmarks,
  removeBookmark,
  renameBookmark
} from '@/services/bookmarks'
import {
  NAVIGATION_HISTORY_LIMIT,
  NavigationHistory
} from '@/services/navigationHistory'
import { extractMarkdownSection, parseMarkdownHeadings } from '@/util/markdownSections'
import {
  OPEN_SEARCH_PER_DOCUMENT_LIMIT,
  buildOpenSearchPattern,
  searchOpenDocuments
} from '@/services/openDocumentSearch'
import { normalizeReadingAnchor, normalizeRenderedAnchor } from '@shared/readingAnchor'
import type { RenderedReadingAnchor, SourceReadingAnchor } from '@shared/types/files'

const setRect = (element: Element, top: number, height: number): void => {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    top,
    bottom: top + height,
    height,
    left: 0,
    right: 500,
    width: 500,
    x: 0,
    y: top,
    toJSON: () => ({})
  } as DOMRect)
}

const renderedFixture = (markdown: string) => {
  const container = document.createElement('div')
  container.className = 'editor-component mu-editor'
  const inner = document.createElement('div')
  inner.className = 'mu-container'
  const heading = document.createElement('h1')
  heading.textContent = 'Manual'
  const paragraph = document.createElement('p')
  paragraph.textContent = 'First body paragraph'
  const second = document.createElement('p')
  second.textContent = 'Second body paragraph'
  inner.append(heading, paragraph, second)
  container.append(inner)
  document.body.append(container)
  Object.defineProperty(container, 'clientHeight', { configurable: true, value: 600 })
  Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 2000 })
  setRect(container, 100, 600)
  setRect(heading, 100, 40)
  setRect(paragraph, 180, 120)
  setRect(second, 340, 120)
  container.scrollTop = 0
  return { container, heading, paragraph, second, markdown }
}

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

describe('reading anchors', () => {
  it('fingerprints normalised text without keeping the text', () => {
    expect(fingerprintText('  first   body\nparagraph ')).toEqual(
      fingerprintText('first body paragraph')
    )
    expect(fingerprintText('')).toEqual({ hash: 0x811c9dc5, length: 0 })
  })

  it('captures and resolves a rendered block at the viewport top', () => {
    const { container, heading, paragraph, second } = renderedFixture('# Manual\n\nFirst body paragraph\n\nSecond body paragraph\n')
    container.scrollTop = 120
    // Viewport-relative boxes at scrollTop 120: the heading is above the top edge.
    setRect(heading, -20, 40)
    setRect(paragraph, 60, 120)
    setRect(second, 220, 120)
    const info = captureRenderedPosition(container)
    expect(info?.anchor.kind).toBe('rendered')
    expect(info?.anchor.heading?.level).toBe(1)
    expect(info?.headingText).toBe('Manual')
    expect(info?.anchor.blockTextLength).toBeGreaterThan(0)
    const resolved = resolveRenderedAnchor(container, info!.anchor)
    expect(Math.abs(resolved!.scrollTop - 120)).toBeLessThan(0.01)
    expect(resolved!.element.textContent).toBe('First body paragraph')
    expect(info?.blockIndex).toBe(1)
  })

  it('keeps the anchored block after layout and content shifts', () => {
    const { container, heading, paragraph, second } = renderedFixture('Manual\nFirst body paragraph\nSecond body paragraph\n')
    container.scrollTop = 90
    setRect(heading, 10, 40)
    setRect(paragraph, 90, 120)
    setRect(second, 250, 120)
    const { anchor } = captureRenderedPosition(container)!
    // Insert a block before the heading and change block heights; the anchor still finds its text.
    const extra = document.createElement('p')
    extra.textContent = 'Inserted before'
    container.querySelector('.mu-container')!.prepend(extra)
    setRect(extra, 60, 40)
    setRect(container, 100, 600)
    setRect(container.querySelector('h1')!, 150, 40)
    setRect(paragraph, 240, 240)
    const resolved = resolveRenderedAnchor(container, anchor)
    expect(resolved?.element).toBe(paragraph)
    expect(resolved!.scrollTop).toBeGreaterThan(0)
  })

  it('falls back safely when the anchor block no longer exists', () => {
    const { container, heading, paragraph, second } = renderedFixture('Manual\nFirst body paragraph\nSecond body paragraph\n')
    container.scrollTop = 200
    setRect(heading, -100, 40)
    setRect(paragraph, -20, 120)
    setRect(second, 140, 120)
    const { anchor } = captureRenderedPosition(container)!
    expect(anchor.blockOffset).toBe(2)
    second.remove()
    setRect(container, 100, 600)
    expect(resolveRenderedAnchor(container, anchor)).toBeNull()
  })

  it('captures and resolves a logical source line with signed offset', () => {
    const container = document.createElement('div')
    const wrapper = document.createElement('div')
    container.append(wrapper)
    document.body.append(container)
    Object.defineProperty(container, 'clientHeight', { configurable: true, value: 400 })
    Object.defineProperty(container, 'scrollHeight', { configurable: true, value: 2000 })
    setRect(container, 100, 400)
    container.scrollTop = 80
    // The wrapper starts 20px below the viewport top, as a 50px margin can in the real editor.
    setRect(wrapper, 120, 2000)
    const editor = {
      getWrapperElement: () => wrapper,
      lineCount: () => 100,
      heightAtLine: (line: number) => line * 20,
      lineAtHeight: (height: number) => Math.max(0, Math.floor((height - 120) / 20)),
      defaultTextHeight: () => 20
    }
    const info = captureSourcePosition(container, editor)
    expect(info?.anchor.kind).toBe('source')
    expect(info?.anchor.line).toBe(0)
    const resolved = resolveSourceAnchor(container, editor, info!.anchor)
    expect(Math.abs((resolved ?? 0) - 80)).toBeLessThan(1)
  })

  it('validates stored anchors and ignores malformed ones', () => {
    const anchor: RenderedReadingAnchor = {
      kind: 'rendered',
      heading: { index: 0, level: 1, textHash: 1, textLength: 1, occurrence: 0 },
      blockTag: 'p',
      blockTextHash: 1,
      blockTextLength: 2,
      blockOffset: 3,
      relativeOffset: -0.5,
      scrollTopPx: 10
    }
    expect(normalizeRenderedAnchor({ ...anchor, relativeOffset: 'x' })).toBeNull()
    expect(normalizeRenderedAnchor(anchor)).toEqual(anchor)
    const source: SourceReadingAnchor = { kind: 'source', line: 3, relativeOffset: 0.2, scrollTopPx: 4 }
    expect(normalizeReadingAnchor(source)).toEqual(source)
    expect(normalizeReadingAnchor({ kind: 'rendered', blockTag: '' })).toBeNull()
  })
})

describe('personal bookmarks', () => {
  const anchor: SourceReadingAnchor = { kind: 'source', line: 4, relativeOffset: 0, scrollTopPx: 100 }
  beforeEach(forgetBookmarks)

  it('adds, lists, renames and removes bookmarks per document', () => {
    const added = addBookmark('a.md', { name: '  First   bookmark ', anchor })
    expect(added?.name).toBe('First bookmark')
    expect(listBookmarks('a.md')).toHaveLength(1)
    expect(listBookmarks('b.md')).toEqual([])
    expect(renameBookmark('a.md', added!.id, 'Renamed')).toBe(true)
    expect(listBookmarks('a.md')[0]!.name).toBe('Renamed')
    expect(renameBookmark('a.md', added!.id, '   ')).toBe(false)
    expect(removeBookmark('a.md', added!.id)).toBe(true)
    expect(listBookmarks('a.md')).toEqual([])
  })

  it('keeps a bounded number of bookmarks per document and documents', () => {
    for (let index = 0; index <= BOOKMARKS_PER_DOCUMENT_LIMIT; index++) {
      addBookmark('a.md', { name: `B${index}`, anchor, createdAt: index + 1 })
    }
    expect(listBookmarks('a.md')).toHaveLength(BOOKMARKS_PER_DOCUMENT_LIMIT)
    for (let index = 0; index <= BOOKMARKS_DOCUMENT_LIMIT + 2; index++) {
      addBookmark(`${index}.md`, { name: 'B', anchor, createdAt: 1000 + index })
    }
    const stored = JSON.parse(localStorage.getItem(BOOKMARKS_KEY)!)
    expect(stored.length).toBeLessThanOrEqual(BOOKMARKS_DOCUMENT_LIMIT)
    expect(stored[0][0]).not.toBe('0.md')
  })

  it('relocates bookmarks after a rename and ignores damaged storage', () => {
    const added = addBookmark('old.md', { name: 'Keep', anchor })!
    relocateBookmarks('old.md', 'new.md')
    expect(listBookmarks('old.md')).toEqual([])
    expect(listBookmarks('new.md')[0]!.id).toBe(added.id)
    localStorage.setItem(BOOKMARKS_KEY, '{broken')
    expect(listBookmarks('new.md')).toEqual([])
  })
})

describe('navigation history', () => {
  const entry = (tabId: string, line: number) => ({
    tabId,
    anchor: { kind: 'source' as const, line, relativeOffset: 0, scrollTopPx: line * 10 },
    kind: 'heading',
    at: line
  })

  it('moves back and forward and clears the forward branch on a new navigation', () => {
    const history = new NavigationHistory(4)
    history.record(entry('a', 1))
    history.record(entry('a', 2))
    const firstBack = history.back(entry('a', 3))
    expect(firstBack?.anchor.kind === 'source' && firstBack.anchor.line).toBe(2)
    expect(history.forwardDepth).toBe(1)
    const forward = history.forward(entry('a', 2))
    expect(forward?.anchor.kind === 'source' && forward.anchor.line).toBe(3)
    history.record(entry('a', 9))
    expect(history.forwardDepth).toBe(0)
  })

  it('deduplicates consecutive origins, bounds the stack and prunes closed tabs', () => {
    const history = new NavigationHistory(2)
    history.record(entry('a', 1))
    history.record(entry('a', 1))
    expect(history.backDepth).toBe(1)
    history.record(entry('b', 2))
    history.record(entry('c', 3))
    expect(history.backDepth).toBe(2)
    history.prune(new Set(['c']))
    expect(history.backDepth).toBe(1)
    expect(NAVIGATION_HISTORY_LIMIT).toBeGreaterThan(2)
  })
})

describe('Markdown section extraction', () => {
  const document = [
    '---',
    'title: Sample',
    '---',
    '',
    '# Manual',
    '',
    'Intro',
    '',
    '## Usage',
    '',
    'Run it  ',
    '',
    '### Details',
    '',
    '```md',
    '# not a heading',
    '```',
    '',
    '## Next',
    '',
    'End'
  ].join('\n')

  it('parses ATX headings outside fences and front matter', () => {
    const headings = parseMarkdownHeadings(document)
    expect(headings.map((heading) => [heading.level, heading.line])).toEqual([
      [1, 4],
      [2, 8],
      [3, 12],
      [2, 18]
    ])
    expect(headings[0].endLine).toBe(21)
    expect(headings[1].endLine).toBe(18)
    expect(headings[2].endLine).toBe(18)
  })

  it('copies the heading plus all subordinate content and keeps Markdown structure', () => {
    expect(extractMarkdownSection(document, 1)).toBe(
      ['## Usage', '', 'Run it  ', '', '### Details', '', '```md', '# not a heading', '```', ''].join('\n')
    )
    expect(extractMarkdownSection(document, 2)).toBe(
      ['### Details', '', '```md', '# not a heading', '```', ''].join('\n')
    )
    expect(extractMarkdownSection(document, 9)).toBeNull()
  })

  it('supports Setext headings and does not include a following sibling heading', () => {
    const setext = 'Title\n=====\n\nOne\n\nTwo\n---\n\nBody\n\nThree\n=====\n\nOther\n'
    const headings = parseMarkdownHeadings(setext)
    expect(headings.map((heading) => [heading.level, heading.title])).toEqual([
      [1, 'Title'],
      [2, 'Two'],
      [1, 'Three']
    ])
    expect(extractMarkdownSection(setext, 0)).toBe('Title\n=====\n\nOne\n\nTwo\n---\n\nBody\n')
    expect(extractMarkdownSection(setext, 1)).toBe('Two\n---\n\nBody\n')
  })
})

describe('search across open documents', () => {
  const docs = [
    { id: 'a', path: 'a.md', name: 'a.md', text: 'alpha\nBeta alpha\nalpha alpha\n' },
    { id: 'b', path: 'b.txt', name: 'b.txt', text: 'nothing here\n' },
    { id: 'c', path: '', name: 'Untitled', text: 'unsaved alpha' }
  ]

  it('groups matches by document and counts them, including unsaved text', async() => {
    const outcome = await searchOpenDocuments(docs, 'alpha', { caseSensitive: true }).promise
    expect(outcome.error).toBeNull()
    expect(outcome.documents.map((entry) => [entry.documentId, entry.matches.length])).toEqual([
      ['a', 4],
      ['c', 1]
    ])
    expect(outcome.documents[0]!.matches[0]).toEqual({
      lineText: 'alpha',
      range: [
        [0, 0],
        [0, 5]
      ]
    })
  })

  it('reports invalid and empty-matching regular expressions', async() => {
    expect(buildOpenSearchPattern('(', { useRegex: true })).toEqual({ error: 'invalidRegex' })
    expect(buildOpenSearchPattern('a*', { useRegex: true })).toEqual({ error: 'matchesEmpty' })
    const outcome = await searchOpenDocuments(docs, '(', { useRegex: true }).promise
    expect(outcome.error).toBe('invalidRegex')
  })

  it('supports whole-word matches and stops at the configured limit', async() => {
    const outcome = await searchOpenDocuments(docs, 'alpha', { wholeWord: true, perDocumentLimit: 2 }).promise
    expect(outcome.documents[0]!.matches).toHaveLength(2)
    expect(outcome.limited).toBe(true)
    expect(OPEN_SEARCH_PER_DOCUMENT_LIMIT).toBeGreaterThan(2)
  })

  it('can be cancelled while scanning a large document and keeps documents untouched', async() => {
    const large = { id: 'big', path: 'big.log', name: 'big.log', text: Array.from({ length: 5000 }, (_, i) => `line ${i}`).join('\n') }
    const handle = searchOpenDocuments([large], 'missing')
    handle.cancel()
    const outcome = await handle.promise
    expect(outcome.cancelled).toBe(true)
    expect(large.text.startsWith('line 0')).toBe(true)
  })
})
