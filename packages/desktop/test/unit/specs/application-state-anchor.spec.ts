import { describe, expect, it } from 'vitest'
import { parseDocument } from '../../../src/main/applicationState/codec'
import type { RenderedReadingAnchor, SourceReadingAnchor } from '../../../src/shared/types/files'

const base = {
  id: '11111111-1111-1111-1111-111111111111',
  title: 'a.md',
  readOnly: false,
  resource: { kind: 'untitled' },
  content: { kind: 'empty' },
  saveFormat: {
    encoding: { encoding: 'utf8', isBom: false },
    lineEnding: 'lf',
    adjustLineEndingOnSave: false,
    trimTrailingNewline: 1
  }
}

const renderedAnchor: RenderedReadingAnchor = {
  kind: 'rendered',
  heading: { index: 0, level: 1, textHash: 10, textLength: 4, occurrence: 0 },
  blockTag: 'heading-1',
  blockTextHash: 10,
  blockTextLength: 4,
  blockOffset: 0,
  relativeOffset: -0.5,
  scrollTopPx: 120
}

const sourceAnchor: SourceReadingAnchor = {
  kind: 'source',
  line: 12,
  relativeOffset: 0.25,
  scrollTopPx: 300
}

describe('document view anchors in saved state', () => {
  it('keeps valid anchors through the snapshot codec', () => {
    const snapshot = parseDocument({
      ...base,
      view: {
        contentSha256: 'a'.repeat(64),
        sourceSelection: null,
        muyaSelection: null,
        sourceScrollTopPx: 300,
        renderedScrollTopPx: 100,
        collapsedOutlineKeys: ['["a",0]'],
        sourceAnchor,
        renderedAnchor
      }
    })
    expect(snapshot?.view?.sourceAnchor).toEqual(sourceAnchor)
    expect(snapshot?.view?.renderedAnchor).toEqual(renderedAnchor)
  })

  it('drops malformed anchors without losing the rest of the view', () => {
    const snapshot = parseDocument({
      ...base,
      view: {
        contentSha256: 'a'.repeat(64),
        sourceSelection: null,
        muyaSelection: null,
        sourceScrollTopPx: 300,
        renderedScrollTopPx: 100,
        collapsedOutlineKeys: [],
        sourceAnchor: { ...sourceAnchor, relativeOffset: 'bad' },
        renderedAnchor: { ...renderedAnchor, blockTag: '' }
      }
    })
    expect(snapshot?.view?.renderedScrollTopPx).toBe(100)
    expect(snapshot?.view?.sourceAnchor).toBeNull()
    expect(snapshot?.view?.renderedAnchor).toBeNull()
  })
})
