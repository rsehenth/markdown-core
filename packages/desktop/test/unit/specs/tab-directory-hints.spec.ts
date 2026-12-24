import { describe, expect, it } from 'vitest'
import { tabDirectoryHints } from '@/components/editorWithTabs/tabDirectoryHints'

const tab = (id: string, pathname: string, filename = 'a.md') => ({ id, pathname, filename })

describe('tab directory hints', () => {
  it('adds nothing when every name is unique', () => {
    expect(tabDirectoryHints([tab('1', '/x/a.md'), tab('2', '/x/b.md', 'b.md')], '/').size).toBe(0)
  })

  it('shows the shortest parent suffix that tells same-named files apart', () => {
    const hints = tabDirectoryHints(
      [tab('1', 'C:\\one\\docs\\a.md'), tab('2', 'C:\\two\\docs\\a.md'), tab('3', 'C:\\notes\\a.md')],
      '\\'
    )
    expect([...hints]).toEqual([
      ['1', 'one\\docs'],
      ['2', 'two\\docs'],
      ['3', 'notes']
    ])
  })

  it('gives an unsaved namesake no invented directory', () => {
    const hints = tabDirectoryHints([tab('1', '/x/a.md'), tab('2', '')], '/')
    expect([...hints]).toEqual([['1', 'x']])
  })
})
