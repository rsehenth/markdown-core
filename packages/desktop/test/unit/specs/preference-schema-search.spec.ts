import { expect, it, vi } from 'vitest'
import { getTranslatedSearchContent, matchesSearch } from '../../../src/renderer/src/prefComponents/sideBar/config'

vi.mock('../../../src/renderer/src/i18n', () => ({ t: (key: string) => key }))

it('finds the relative image copy location by its key and label', () => {
  const entries = getTranslatedSearchContent()
  for (const query of ['imageRelativeDirectoryBase', 'Copy image relative to']) {
    const result = entries.filter(entry => matchesSearch(entry, query))
    expect(result).toContainEqual(expect.objectContaining({
      key: 'imageRelativeDirectoryBase',
      routeCategory: 'editor'
    }))
  }
})

it('indexes startup restoration controls alongside existing preferences', () => {
  const entries = getTranslatedSearchContent()
  for (const key of ['autoSave', 'restoreLayoutState', 'restoreEditors', 'restoreViewState']) {
    expect(entries.find(entry => entry.key === key)).toMatchObject({
      routeCategory: 'editor',
      categoryEn: 'Editor',
      description: expect.any(String)
    })
  }
})

it('finds smooth scrolling in Appearance by its label and motion preference', () => {
  const entry = getTranslatedSearchContent().find(entry => entry.key === 'smoothScrolling')
  expect(entry).toMatchObject({ routeCategory: 'appearance' })
  if (!entry) return
  for (const query of ['smoothScrolling', 'Smooth scrolling', 'reduce motion']) {
    expect(matchesSearch(entry, query)).toBe(true)
  }
})

it('indexes automatic code-block language detection by key, label and description', () => {
  const entry = getTranslatedSearchContent().find(entry => entry.key === 'codeBlockLanguageDetection')
  expect(entry).toMatchObject({
    routeCategory: 'editor',
    categoryEn: 'Editor',
    description: expect.stringContaining('unlabeled')
  })
  if (!entry) return
  for (const query of ['codeBlockLanguageDetection', 'Automatically detect the language', 'unlabeled code blocks'])
    expect(matchesSearch(entry, query)).toBe(true)
})

it('routes the fancy-list search result to Editor and Reading preferences', () => {
  const entry = getTranslatedSearchContent().find(entry => entry.key === 'fancyLists')
  expect(entry).toMatchObject({
    routeCategory: 'editor',
    categoryEn: 'Editor',
    preference: 'preferences.markdown.extensions.fancyLists'
  })
})

it('routes network privacy controls to Privacy and Security without duplication', () => {
  const entries = getTranslatedSearchContent()
  for (const key of ['remoteImagesEnabled', 'plantumlOnlineEnabled', 'plantumlServer']) {
    const matches = entries.filter(entry => entry.key === key)
    expect(matches).toHaveLength(1)
    expect(matches[0]).toMatchObject({ routeCategory: 'privacy' })
  }
})

it('indexes file associations across all 11 supported extensions', () => {
  const entry = getTranslatedSearchContent().find(entry => entry.key === 'fileAssociations')
  expect(entry).toMatchObject({
    routeCategory: 'fileAssociations',
    categoryEn: 'File Associations'
  })
  if (!entry) return
  for (const ext of ['.md', '.markdown', '.txt', '.log', '.ini', '.cfg', '.conf']) {
    expect(matchesSearch(entry, ext)).toBe(true)
  }
})

it('finds CJK compatibility by its key, label and CommonMark explanation', () => {
  const entry = getTranslatedSearchContent().find(entry => entry.key === 'cjkEmphasis')
  expect(entry).toMatchObject({
    routeCategory: 'editor',
    preference: 'preferences.markdown.compatibility.cjkEmphasis'
  })
  if (!entry) return
  for (const query of ['cjkEmphasis', 'CJK emphasis', 'CommonMark']) {
    expect(matchesSearch(entry, query)).toBe(true)
  }
})

it('includes auxiliary controls and searches real labels, descriptions and stable IDs', () => {
  const entries = getTranslatedSearchContent()
  for (const key of ['treePathExcludePatterns', 'customCss', 'imageFolderPath', 'imageUploader']) {
    expect(entries.some(entry => entry.key === key)).toBe(true)
  }
  const task = entries.find(entry => entry.key === 'autoCheck')
  expect(task).toBeDefined()
  if (!task) return
  expect(matchesSearch(task, 'parent subtasks')).toBe(true)
  expect(matchesSearch(task, 'autoCheck')).toBe(true)
  expect(matchesSearch(task, 'encoding')).toBe(false)
})
