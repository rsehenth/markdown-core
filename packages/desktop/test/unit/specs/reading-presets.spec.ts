import { beforeEach, describe, expect, it } from 'vitest'
import {
  READING_PRESETS,
  activePreset,
  presetChange,
  type Typography
} from '@/util/readingPresets'
import {
  POSITIONS_KEY,
  POSITIONS_LIMIT,
  forgetPositions,
  recallPosition,
  rememberPosition
} from '@/services/readingPositions'
import defaults from '../../../static/preference.json'
import schema from '@shared/preferences/schema.json'

const own: Typography = {
  editorFontFamily: defaults.editorFontFamily,
  fontSize: defaults.fontSize,
  lineHeight: defaults.lineHeight,
  paragraphSpacing: defaults.paragraphSpacing,
  pageMargin: defaults.pageMargin,
  editorLineWidth: defaults.editorLineWidth,
  codeFontSize: defaults.codeFontSize
}

describe('reading presets', () => {
  it('reads an untouched profile as Custom, so nothing changes until a preset is chosen', () => {
    expect(activePreset(own)).toBe('custom')
    expect(presetChange('custom', own, {}).values).toEqual({})
  })

  it('keeps every preset inside the preference limits', () => {
    const limits = schema as Record<string, { minimum?: number; maximum?: number; pattern?: string }>
    for (const preset of Object.values(READING_PRESETS)) {
      for (const [key, value] of Object.entries(preset)) {
        const { minimum = -Infinity, maximum = Infinity, pattern } = limits[key]!
        if (typeof value === 'number') {
          expect(value).toBeGreaterThanOrEqual(minimum)
          expect(value).toBeLessThanOrEqual(maximum)
        } else if (pattern) expect(value).toMatch(new RegExp(pattern))
      }
    }
  })

  it("saves the user's typography once and brings it back with Custom", () => {
    const first = presetChange('compact', own, {})
    expect(first.previous).toEqual(own)
    const compact = { ...own, ...first.values }
    expect(activePreset(compact)).toBe('compact')

    // Moving between presets must not overwrite what was saved.
    expect(presetChange('technical', compact, { ...own }).previous).toBeUndefined()
    expect(presetChange('custom', compact, { ...own }).values).toEqual(own)
  })

  it('treats an edited preset as Custom and leaves it alone', () => {
    const edited = { ...own, ...READING_PRESETS.compact, fontSize: 15 }
    expect(activePreset(edited)).toBe('custom')
    expect(presetChange('custom', edited, { ...own }).values).toEqual({})
    expect(presetChange('comfortable', edited, { ...own }).previous).toEqual(edited)
  })

  it('ignores unknown or mistyped stored values', () => {
    const current = { ...own, ...READING_PRESETS.compact }
    const stored = { fontSize: '40', lineHeight: 1.6, theme: 'dark' }
    expect(presetChange('custom', current, stored).values).toEqual({ lineHeight: 1.6 })
  })
})

describe('reading position history', () => {
  const view = (top: number) => ({
    contentSha256: 'a'.repeat(64),
    sourceSelection: null,
    muyaSelection: null,
    sourceScrollTopPx: 0,
    renderedScrollTopPx: top,
    collapsedOutlineKeys: []
  })
  beforeEach(forgetPositions)

  it('recalls by path and forgets a document read from the top again', () => {
    rememberPosition('a.md', view(120))
    expect(recallPosition('a.md')?.renderedScrollTopPx).toBe(120)
    expect(recallPosition('b.md')).toBeNull()
    rememberPosition('a.md', view(0))
    expect(recallPosition('a.md')).toBeNull()
  })

  it('does not keep document text from a selected image', () => {
    const selection = { kind: 'image', path: [0], range: { start: 0, end: 9 }, raw: '![a](b.png)' }
    rememberPosition('a.md', { ...view(1), muyaSelection: selection as never })
    expect(localStorage.getItem(POSITIONS_KEY)).not.toContain('b.png')
  })

  it('keeps only the most recently closed documents', () => {
    for (let i = 0; i <= POSITIONS_LIMIT; i++) rememberPosition(`${i}.md`, view(i + 1))
    expect(recallPosition('0.md')).toBeNull()
    expect(recallPosition(`${POSITIONS_LIMIT}.md`)).not.toBeNull()
    expect(JSON.parse(localStorage.getItem(POSITIONS_KEY)!)).toHaveLength(POSITIONS_LIMIT)
  })

  it('ignores damaged storage', () => {
    localStorage.setItem(POSITIONS_KEY, '{not json')
    expect(recallPosition('a.md')).toBeNull()
    localStorage.setItem(POSITIONS_KEY, '[["a.md", {"renderedScrollTopPx": "x"}]]')
    expect(recallPosition('a.md')).toBeNull()
  })
})
