import { describe, expect, it } from 'vitest'
import { actionState } from '../../../src/renderer/src/components/formatPanel/actionState'
import type { ApplicationMenuState } from '../../../src/renderer/src/store/editor'

const caret = (state: Partial<ApplicationMenuState> = {}): ApplicationMenuState => ({
  isDisabled: false,
  isMultiline: false,
  isLooseListItem: false,
  isTaskList: false,
  isCodeFences: false,
  isCodeContent: false,
  isTable: false,
  hasFrontMatter: false,
  affiliation: {},
  ...state
})
const paragraph = (type: string, menu: ApplicationMenuState | null) =>
  actionState({ event: 'paragraph', type }, menu, {})
const format = (type: string, menu: ApplicationMenuState, formats: Record<string, boolean> = {}) =>
  actionState({ event: 'format', type }, menu, formats)

describe('formatting panel action state', () => {
  it('is neutral before the engine reports a caret', () => {
    expect(paragraph('heading 1', null)).toEqual({ active: false, available: true })
  })

  it('marks the inline formats and every block around the caret', () => {
    expect(format('del', caret(), { del: true }).active).toBe(true)
    const nested = caret({ affiliation: { h3: true, blockquote: true, task: true } })
    for (const type of ['heading 3', 'blockquote', 'ul-task']) {
      expect(paragraph(type, nested).active).toBe(true)
    }
    for (const type of ['heading 2', 'ul-bullet', 'ol-bullet', 'table']) {
      expect(paragraph(type, nested).active).toBe(false)
    }
  })

  it('does not mark a GitHub alert as a plain quote', () => {
    const alert = caret({ affiliation: { blockquote: true }, alertType: 'Note' })
    expect(paragraph('blockquote', alert).active).toBe(false)
  })

  it('keeps inline formats in a table cell and drops the block commands', () => {
    const cell = caret({ isTable: true, isDisabled: true, isCodeFences: true })
    expect(format('strong', cell).available).toBe(true)
    expect(paragraph('table', cell)).toEqual({ active: true, available: false })
    expect(paragraph('heading 1', cell).available).toBe(false)
  })

  it('leaves only the code fence toggle inside code', () => {
    const code = caret({
      isCodeFences: true,
      isCodeContent: true,
      affiliation: { fencecode: true }
    })
    expect(format('strong', code).available).toBe(false)
    expect(paragraph('pre', code)).toEqual({ active: true, available: true })
    expect(paragraph('ul-bullet', code).available).toBe(false)
  })

  it('limits a selection across blocks and a second front matter', () => {
    const across = caret({ isMultiline: true })
    expect(format('link', across).available).toBe(false)
    expect(format('em', across).available).toBe(true)
    expect(paragraph('ol-bullet', across).available).toBe(true)
    expect(paragraph('heading 2', across).available).toBe(false)
    expect(paragraph('front-matter', caret({ hasFrontMatter: true })).available).toBe(false)
  })
})
