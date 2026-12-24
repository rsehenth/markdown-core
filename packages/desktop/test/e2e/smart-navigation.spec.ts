import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import {
  captureClipboard,
  expectClipboardUntouched,
  readClipboardWrites
} from './clipboardFence'
import { clickMenuById, launchElectron, openViaDialog, waitForEditor } from './helpers'

// Set STAGE11E_SHOTS to a directory to keep screenshots of the run.
const shots = process.env.STAGE11E_SHOTS
const shot = async(page: Page, name: string): Promise<void> => {
  if (!shots) return
  fs.mkdirSync(shots, { recursive: true })
  await page.screenshot({ path: path.join(shots, `${name}.png`) })
}

const setPreference = (page: Page, preferences: Record<string, unknown>) =>
  page.evaluate(
    (value) => window.electron.ipcRenderer.send('mt::set-user-preference', value),
    preferences
  )

const resize = (app: ElectronApplication, width: number, height: number) =>
  app.evaluate(({ BrowserWindow }, size) => {
    const [win] = BrowserWindow.getAllWindows() as [Electron.BrowserWindow]
    win.unmaximize()
    win.setSize(size.width, size.height)
  }, { width, height })

const tab = (page: Page, name: string) =>
  page.locator('.editor-tabs li[data-id]').filter({ hasText: name })

const popupAction = async(
  app: ElectronApplication,
  trigger: () => Promise<void>,
  wantedLabel: string
): Promise<Array<{ id?: string; label?: string; enabled?: boolean }>> => {
  await app.evaluate(({ ipcMain }, wanted) => {
    const state = globalThis as unknown as {
      popupItems?: Array<{ id?: string; label?: string; enabled?: boolean }> | null
      popupWanted?: string
    }
    state.popupItems = null
    state.popupWanted = wanted
    ipcMain.removeAllListeners('mt::menu::popup')
    ipcMain.on('mt::menu::popup', (event, template: Array<{ id?: string; label?: string; enabled?: boolean; type?: string }>) => {
      state.popupItems = template
        .filter((item) => item.type !== 'separator')
        .map(({ id, label, enabled }) => ({ id, label, enabled }))
      const item = template.find((entry) => entry.label === wanted && entry.enabled !== false)
      if (item?.id) event.sender.send('mt::menu::click', { id: item.id })
      event.sender.send('mt::menu::closed')
    })
  }, wantedLabel)
  await trigger()
  await expect.poll(() => app.evaluate(() => (globalThis as unknown as { popupItems?: unknown }).popupItems)).not.toBeNull()
  return app.evaluate(() => (globalThis as unknown as { popupItems?: Array<{ id?: string; label?: string; enabled?: boolean }> }).popupItems ?? [])
}

const headingLabels = (page: Page) => page.locator('.side-bar-toc .el-tree-node__label')

const scrollOutlineToHeading = async(page: Page, text: string, offset = 5): Promise<void> => {
  await page.evaluate(({ text, offset }) => {
    const container = document.querySelector<HTMLElement>('.editor-component')
    const headings = [...document.querySelectorAll<HTMLElement>('.mu-container > h1, .mu-container > h2, .mu-container > h3, .mu-container > h4, .mu-container > h5, .mu-container > h6')]
    const titleOf = (element: Element): string =>
      (element.textContent ?? '').trim().replace(/^#{1,6}\s*/, '').replace(/\s+#+\s*$/, '')
    const heading = headings.find((element) => titleOf(element) === text)
    if (!container || !heading) {
      throw new Error(`Missing heading ${text}; active=${document.querySelector('.editor-tabs li.active')?.textContent ?? ''}; count=${headings.length}; sample=${headings.slice(0, 5).map(titleOf).join('|')}`)
    }
    const delta = heading.getBoundingClientRect().top - container.getBoundingClientRect().top + offset
    container.scrollTop += delta
  }, { text, offset })
}

const headingTop = (page: Page, text: string) =>
  page.evaluate((wanted) => {
    const container = document.querySelector<HTMLElement>('.editor-component')
    const headings = [...document.querySelectorAll<HTMLElement>('.mu-container > h1, .mu-container > h2, .mu-container > h3, .mu-container > h4, .mu-container > h5, .mu-container > h6')]
    const heading = headings.find((element) =>
      (element.textContent ?? '').trim().replace(/^#{1,6}\s*/, '').replace(/\s+#+\s*$/, '') === wanted
    )
    if (!container || !heading) return Infinity
    return heading.getBoundingClientRect().top - container.getBoundingClientRect().top
  }, text)

const topRenderedBlock = (page: Page) =>
  page.evaluate(() => {
    const container = document.querySelector<HTMLElement>('.editor-component')
    if (!container) return ''
    const edge = container.getBoundingClientRect().top
    const block = [...document.querySelectorAll<HTMLElement>('.mu-container > *')]
      .find((element) => element.getBoundingClientRect().height > 0 && element.getBoundingClientRect().bottom > edge)
    if (!block) return ''
    const raw = (block.textContent ?? '').trim()
    const clean = /^H[1-6]$/.test(block.tagName)
      ? raw.replace(/^#{1,6}\s*/, '').replace(/\s+#+\s*$/, '')
      : raw
    return clean.slice(0, 40)
  })

const sourceTopLine = (page: Page) =>
  page.evaluate(() => {
    const container = document.querySelector<HTMLElement>('.source-code')
    const cm = (document.querySelector('.source-code .CodeMirror') as (Element & { CodeMirror?: { lineAtHeight(height: number, mode?: string): number } }) | null)?.CodeMirror
    if (!container || !cm) return -1
    return cm.lineAtHeight(container.getBoundingClientRect().top + 1, 'window')
  })

const sourceCursorLine = (page: Page) =>
  page.evaluate(() => {
    const cm = (document.querySelector('.source-code .CodeMirror') as (Element & { CodeMirror?: { getCursor(): { line: number } } }) | null)?.CodeMirror
    return cm?.getCursor().line ?? -1
  })

const closeTab = async(page: Page, name: string): Promise<void> => {
  const item = tab(page, name)
  await item.hover()
  await item.locator('.close-icon').click()
  await expect(item).toHaveCount(0)
}

test('Stage 11E: anchor reading position, bookmarks, history and open-document search', async() => {
  test.setTimeout(420_000)
  const demo = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11e-'))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11e-profile-'))
  const manual = path.join(demo, 'Manual.md')
  const notes = path.join(demo, 'notes.txt')
  const settings = path.join(demo, 'settings.ini')
  const MANUAL = '# Manual\n\n' + Array.from({ length: 40 }, (_, index) =>
    `## Section ${index + 1}\n\nParagraph ${index + 1} explains the step in enough words to wrap across the column and give the reader something to follow while scrolling.\n\n- first item\n- second item\n`
  ).join('\n')
  const NOTES = Array.from({ length: 320 }, (_, index) => `line ${index + 1}`).join('\r\n')
  const SETTINGS = ['[general]', ...Array.from({ length: 59 }, (_, index) => `key${index + 1}=value${index + 1}`)].join('\r\n')
  fs.writeFileSync(manual, MANUAL)
  fs.writeFileSync(notes, NOTES)
  fs.writeFileSync(settings, SETTINGS)
  const originals = [manual, notes, settings].map((file) => fs.readFileSync(file))

  const { app, page } = await launchElectron([manual, notes, settings], {
    userDataDir,
    preferences: {
      language: 'en',
      theme: 'light',
      followSystemTheme: false,
      showFormatPanel: true,
      editorLineWidth: '100%',
      restoreReadingPosition: true
    },
    windowLayout: { showSideBar: false, showTabBar: true },
    suppressErrorDialog: true
  })
  await captureClipboard(app, page)
  await resize(app, 1400, 900)
  await waitForEditor(page)
  await expect(page.locator('.editor-tabs li[data-id]')).toHaveCount(3)
  await tab(page, 'Manual.md').click()
  await expect(page.locator('.editor-component h1')).toContainText('Manual')

  // Go to Line uses the real logical numbering in text and configuration files.
  await tab(page, 'notes.txt').click()
  await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
  const goToLineButton = page.locator('[data-action="go-to-line-status"]')
  const bar = page.locator('.go-to-line-bar')
  await goToLineButton.click()
  await expect(bar).toBeVisible()
  await bar.locator('input').fill('180')
  await bar.locator('input').press('Enter')
  await expect(bar).toBeHidden()
  await expect.poll(() => sourceCursorLine(page)).toBe(179)
  await expect.poll(() => page.locator('.source-code .CodeMirror').evaluate((element) => {
    const cm = (element as Element & { CodeMirror?: { getLine(line: number): string } }).CodeMirror
    return cm?.getLine(179)
  })).toBe('line 180')

  await tab(page, 'settings.ini').click()
  await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
  await goToLineButton.click()
  await expect(bar).toBeVisible()
  await bar.locator('input').fill('999')
  await bar.locator('input').press('Enter')
  await expect(bar.locator('.error')).toContainText('60')
  await bar.locator('input').fill('12')
  await bar.locator('input').press('Enter')
  await expect(bar).toBeHidden()
  await expect.poll(() => sourceCursorLine(page)).toBe(11)

  // Anchor-based reading position keeps the same heading through live preset and width changes,
  // and restores it after the document is closed and reopened with a different presentation.
  await tab(page, 'Manual.md').click()
  await expect(page.locator('.editor-component h1')).toContainText('Manual')
  await expect(tab(page, 'Manual.md')).not.toHaveClass(/unsaved/)
  await scrollOutlineToHeading(page, 'Section 18', 5)
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 18/)
  const readingBefore = await headingTop(page, 'Section 18')
  const preset = (name: string) => page.locator(`#format-panel [data-preset="${name}"]`)
  await preset('extended').check()
  await expect(preset('extended')).toBeChecked()
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 18/)
  await expect.poll(async() => Math.abs((await headingTop(page, 'Section 18')) - readingBefore)).toBeLessThan(40)
  await setPreference(page, { editorLineWidth: '640px' })
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 18/)
  await shot(page, '01-reading-anchor-live-preset')

  // Close while the heading is at the top, then change the preset and width before reopening.
  await expect(tab(page, 'Manual.md')).not.toHaveClass(/unsaved/)
  await closeTab(page, 'Manual.md')
  await setPreference(page, { documentLayout: 'wide' })
  await openViaDialog(app, page, 'mt::cmd-open-file', manual)
  await expect(page.locator('.editor-component h1')).toContainText('Manual')
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 18/)
  await expect.poll(async() => Math.abs(await headingTop(page, 'Section 18'))).toBeLessThan(60)
  await shot(page, '02-anchor-after-preset-width')

  // An external edit keeps the anchor when the hash no longer matches; the document is never modified by the app.
  await expect(tab(page, 'Manual.md')).not.toHaveClass(/unsaved/)
  await closeTab(page, 'Manual.md')
  fs.writeFileSync(manual, MANUAL + '\nAppended outside.\n')
  await openViaDialog(app, page, 'mt::cmd-open-file', manual)
  await expect(page.locator('.editor-component')).toContainText('Appended outside.')
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 18/)
  fs.writeFileSync(manual, originals[0]!)
  await expect(page.locator('.editor-component')).not.toContainText('Appended outside.')

  // A text file restores the same logical line after its font and width change.
  await tab(page, 'notes.txt').click()
  await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
  await goToLineButton.click()
  await expect(bar).toBeVisible()
  await bar.locator('input').fill('180')
  await bar.locator('input').press('Enter')
  await expect(bar).toBeHidden()
  await expect.poll(() => sourceCursorLine(page)).toBe(179)
  const sourceLineBefore = await sourceTopLine(page)
  await expect(tab(page, 'notes.txt')).not.toHaveClass(/unsaved/)
  await closeTab(page, 'notes.txt')
  await setPreference(page, {
    codeFontSize: 18,
    lineHeight: 2,
    codeFontFamily: 'Consolas',
    editorLineWidth: '700px'
  })
  await openViaDialog(app, page, 'mt::cmd-open-file', notes)
  await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
  await expect.poll(async() => Math.abs((await sourceTopLine(page)) - sourceLineBefore)).toBeLessThanOrEqual(2)
  await shot(page, '03-anchor-text-file')

  await setPreference(page, {
    codeFontSize: 14,
    lineHeight: 1.6,
    codeFontFamily: 'DejaVu Sans Mono',
    editorLineWidth: '',
    documentLayout: 'document',
    fontSize: 16,
    paragraphSpacing: 0.5,
    pageMargin: 50,
    editorFontFamily: 'Open Sans'
  })

  // Personal bookmarks: add, list per document, rename, remove and jump.
  await tab(page, 'Manual.md').click()
  await expect(page.locator('.editor-component h1')).toContainText('Manual')
  await scrollOutlineToHeading(page, 'Section 10', 5)
  const navTrigger = page.locator('[data-action="navigation-menu"]')
  const navPanel = page.locator('.navigation-panel')
  const addBookmark = page.locator('[data-action="add-bookmark"]')
  await navTrigger.click()
  await expect(navPanel).toBeVisible()
  await addBookmark.click()
  await expect(navPanel.locator('.bookmark-jump')).toHaveText(['Section 10'])
  await page.keyboard.press('Escape')
  await expect(navPanel).toBeHidden()

  await tab(page, 'notes.txt').click()
  await navTrigger.click()
  await expect(navPanel.locator('.empty')).toHaveText('No bookmarks in this document')
  await page.keyboard.press('Escape')
  await tab(page, 'Manual.md').click()
  await scrollOutlineToHeading(page, 'Section 20', 5)
  await navTrigger.click()
  await expect(navPanel.locator('.bookmark-jump')).toHaveCount(1)
  await addBookmark.click()
  await expect(navPanel.locator('.bookmark-jump')).toHaveCount(2)
  await shot(page, '04-bookmarks')
  const firstRow = navPanel.locator('.bookmark-row').filter({ hasText: 'Section 10' })
  await firstRow.locator('[data-action="rename-bookmark"]').click()
  const renameInput = navPanel.locator('.bookmark-input')
  await renameInput.fill('Checkpoint 10')
  await renameInput.press('Enter')
  await expect(navPanel.locator('.bookmark-jump')).toContainText(['Checkpoint 10', 'Section 20'])
  const secondRow = navPanel.locator('.bookmark-row').filter({ hasText: 'Section 20' })
  await secondRow.locator('[data-action="remove-bookmark"]').click()
  await expect(navPanel.locator('.bookmark-jump')).toHaveCount(1)
  const storedBookmarks = await page.evaluate(() => localStorage.getItem('markdownCore.bookmarks'))
  expect(storedBookmarks).toContain('Checkpoint 10')
  expect(storedBookmarks).not.toContain('Paragraph 10 explains')
  await navPanel.locator('.bookmark-jump').first().click()
  await expect(navPanel).toBeHidden()
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 10/)
  await clickMenuById(app, 'navigateBackMenuItem')
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 20/)
  await clickMenuById(app, 'navigateForwardMenuItem')
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 10/)

  // Source-mode Markdown Go to Line and an unsaved edit that search must include.
  await expect(tab(page, 'Manual.md')).not.toHaveClass(/unsaved/)
  await clickMenuById(app, 'sourceCodeModeMenuItem')
  await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
  await goToLineButton.click()
  await expect(bar).toBeVisible()
  await bar.locator('input').fill('5')
  await bar.locator('input').press('Enter')
  await expect(bar).toBeHidden()
  await expect.poll(() => sourceCursorLine(page)).toBe(4)
  await page.evaluate(() => {
    const cm = (document.querySelector('.source-code .CodeMirror') as (Element & { CodeMirror?: { lastLine(): number; getLine(line: number): string; setCursor(pos: { line: number; ch: number }): void; focus(): void } }) | null)?.CodeMirror
    if (!cm) throw new Error('Missing source editor')
    const last = cm.lastLine()
    cm.setCursor({ line: last, ch: cm.getLine(last).length })
    cm.focus()
  })
  await page.keyboard.type(' TOKEN-11E ')
  await clickMenuById(app, 'sourceCodeModeMenuItem')
  await expect(page.locator('.editor-component')).toContainText('TOKEN-11E')
  await expect(tab(page, 'Manual.md')).toHaveClass(/unsaved/)

  await tab(page, 'notes.txt').click()
  await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
  await page.evaluate(() => {
    const cm = (document.querySelector('.source-code .CodeMirror') as (Element & { CodeMirror?: { setCursor(pos: { line: number; ch: number }): void; focus(): void } }) | null)?.CodeMirror
    if (!cm) throw new Error('Missing source editor')
    cm.setCursor({ line: 120, ch: 0 })
    cm.focus()
  })
  await page.keyboard.type('TOKEN-11E ')
  await expect(tab(page, 'notes.txt')).toHaveClass(/unsaved/)

  // Search open documents: grouped counts, unsaved edits, direct navigation and history.
  await clickMenuById(app, 'findInOpenDocumentsMenuItem')
  await expect(page.locator('.side-bar-search')).toBeVisible()
  await expect(page.locator('.side-bar-search [data-scope="openDocuments"]')).toHaveAttribute('aria-selected', 'true')
  const searchInput = page.locator('.side-bar-search .search-input')
  await searchInput.fill('TOKEN-11E')
  await searchInput.press('Enter')
  const resultItems = page.locator('.side-bar-search .search-result-item')
  await expect(resultItems).toHaveCount(2)
  await expect(page.locator('.side-bar-search .search-result-info')).toContainText('2 matches in 2 documents')
  const resultNames = resultItems.locator('.filename .name')
  await expect(resultNames).toContainText(['Manual.md', 'notes.txt'])
  await expect(resultItems.locator('.match-count')).toHaveText(['1', '1'])
  await shot(page, '05-open-document-search')

  const manualResult = resultItems.filter({ hasText: 'Manual.md' })
  await manualResult.locator('.matches li').first().click()
  await expect(tab(page, 'Manual.md')).toHaveClass(/active/)
  await expect.poll(() => page.locator('.editor-component').evaluate((element) => {
    const container = element as HTMLElement
    const token = [...container.querySelectorAll('.mu-container > *')]
      .find((block) => block.textContent?.includes('TOKEN-11E'))
    if (!token) return -1
    const rect = token.getBoundingClientRect()
    const bounds = container.getBoundingClientRect()
    return rect.bottom >= bounds.top && rect.top <= bounds.bottom ? 0 : 1
  })).toBe(0)
  await shot(page, '06-search-result-navigation')

  await clickMenuById(app, 'navigateBackMenuItem')
  await expect(tab(page, 'notes.txt')).toHaveClass(/active/)
  await expect.poll(async() => Math.abs((await sourceTopLine(page)) - 120)).toBeLessThanOrEqual(4)
  await clickMenuById(app, 'navigateForwardMenuItem')
  await expect(tab(page, 'Manual.md')).toHaveClass(/active/)
  await expect(page.locator('.editor-component')).toContainText('TOKEN-11E')
  await expect(page.locator('.editor-tabs li[data-id]')).toHaveCount(3)

  await expectClipboardUntouched(app, page)
  await expect(tab(page, 'Manual.md')).toHaveClass(/unsaved/)
  await expect(tab(page, 'notes.txt')).toHaveClass(/unsaved/)
  ;[manual, notes, settings].forEach((file, index) => {
    expect(fs.readFileSync(file).equals(originals[index]!)).toBe(true)
  })
  await app.close()
})

test('Stage 11E: copy section, section folding, search reveal and current heading', async() => {
  test.setTimeout(300_000)
  const demo = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11e-'))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11e-profile-'))
  const manual = path.join(demo, 'Manual.md')
  const setupSection = [
    '## Setup',
    '',
    'Setup body has SECTION-TOKEN inside.',
    '',
    '### Requirements',
    '',
    'Requirement one.',
    '',
    '### Steps',
    '',
    'Step one.',
    '',
    '```md',
    '# not a heading',
    '```',
    ''
  ].join('\n')
  const MANUAL = [
    '# Manual',
    '',
    'Intro paragraph.',
    '',
    setupSection,
    '## Usage',
    '',
    'Usage body paragraph.',
    '',
    '### Flags',
    '',
    'Flags body paragraph.',
    '',
    ...Array.from({ length: 24 }, (_, index) =>
      `## Section ${index + 1}\n\nBody paragraph for section ${index + 1} with enough words to wrap across the column and scroll through the outline.\n`
    )
  ].join('\n')
  fs.writeFileSync(manual, MANUAL)
  const original = fs.readFileSync(manual)

  let { app, page } = await launchElectron([manual], {
    userDataDir,
    preferences: {
      language: 'en',
      theme: 'light',
      followSystemTheme: false,
      editorLineWidth: '900px'
    },
    windowLayout: { showSideBar: false, showTabBar: true },
    suppressErrorDialog: true
  })
  await captureClipboard(app, page)
  await resize(app, 1400, 900)
  await waitForEditor(page)
  await expect(page.locator('.document-outline')).toHaveClass(/is-expanded/)
  await expect(page.locator('.editor-component h1')).toContainText('Manual')

  // The outline highlights the visible section, but browsing the outline keeps its scroll position.
  const currentHeading = page.locator('.side-bar-toc .is-current > .el-tree-node__content .el-tree-node__label')
  await scrollOutlineToHeading(page, 'Section 5', 5)
  await expect(currentHeading).toHaveText('Section 5')
  const tree = page.locator('.side-bar-toc .el-tree')
  await tree.dispatchEvent('wheel')
  const treeScroll = await tree.evaluate((element) => {
    element.scrollTop = 120
    return element.scrollTop
  })
  await scrollOutlineToHeading(page, 'Section 15', 5)
  await expect(currentHeading).toHaveText('Section 15')
  expect(Math.abs((await tree.evaluate((element) => element.scrollTop)) - treeScroll)).toBeLessThan(2)
  await page.locator('.mu-editor').dispatchEvent('wheel')

  // Collapse the Setup section from the outline context menu; hidden content stays in the document.
  const setupLabel = headingLabels(page).filter({ hasText: /^Setup$/ })
  const setupPara = page.locator('.mu-container p.mu-paragraph').filter({ hasText: 'Setup body has SECTION-TOKEN inside.' })
  await expect(setupPara).toBeVisible()
  await popupAction(app, () => setupLabel.click({ button: 'right' }), 'Collapse Section')
  const setupToggle = page.locator('.mu-container > h2').filter({ hasText: 'Setup' }).locator('.mu-fold-toggle')
  await expect(setupToggle).toHaveAttribute('aria-expanded', 'false')
  await expect(setupPara).toBeHidden()
  await expect(page.locator('.mu-container p.mu-paragraph').filter({ hasText: 'Setup body has SECTION-TOKEN inside.' })).toHaveCount(1)
  await shot(page, '07-section-collapsed')

  // Copying the collapsed section still returns its complete Markdown, including nested headings and hidden lines.
  await popupAction(app, () => setupLabel.click({ button: 'right' }), 'Copy Section as Markdown')
  await expect.poll(() => readClipboardWrites(app).then((writes) => writes.length)).toBeGreaterThan(0)
  const copiedSetup = (await readClipboardWrites(app)).at(-1)
  expect(copiedSetup).toBe(setupSection)
  expect(copiedSetup).not.toContain('## Usage')
  expect(copiedSetup).not.toContain('line number')

  // Searching an open document reveals the folded content around its match.
  await clickMenuById(app, 'findInOpenDocumentsMenuItem')
  await expect(page.locator('.side-bar-search')).toBeVisible()
  const searchInput = page.locator('.side-bar-search .search-input')
  await searchInput.fill('SECTION-TOKEN')
  await searchInput.press('Enter')
  await expect(page.locator('.side-bar-search .search-result-item .match-count')).toHaveText('1')
  await page.locator('.side-bar-search .search-result-item .matches li').first().click()
  await expect(setupPara).toBeVisible()
  await expect(setupToggle).toHaveAttribute('aria-expanded', 'true')
  // A nested heading copies only its own section.
  const requirementsLabel = headingLabels(page).filter({ hasText: /^Requirements$/ })
  await popupAction(app, () => requirementsLabel.click({ button: 'right' }), 'Copy Section as Markdown')
  await expect.poll(() => readClipboardWrites(app).then((writes) => writes.length)).toBeGreaterThan(1)
  const copiedRequirements = (await readClipboardWrites(app)).at(-1)
  expect(copiedRequirements).toBe('### Requirements\n\nRequirement one.\n')
  expect(copiedRequirements).not.toContain('### Steps')

  expect(fs.readFileSync(manual).equals(original)).toBe(true)

  // The session store restores the anchor after a force exit as well.
  await scrollOutlineToHeading(page, 'Section 10', 5)
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 10/)
  await page.waitForTimeout(800)
  const statePath = path.join(userDataDir, 'state', 'application-state.json')
  await expect.poll(() => {
    try {
      const state = JSON.parse(fs.readFileSync(statePath, 'utf8'))
      return Boolean(state.session.windows[0]?.documents[0]?.view?.renderedAnchor)
    } catch {
      return false
    }
  }).toBe(true)
  await app.close()
  ;({ app, page } = await launchElectron([], { userDataDir, suppressErrorDialog: true }))
  await captureClipboard(app, page)
  await waitForEditor(page)
  await expect(page.locator('.editor-component h1')).toContainText('Manual')
  await expect.poll(() => topRenderedBlock(page)).toMatch(/^Section 10/)
  await expect.poll(async() => Math.abs(await headingTop(page, 'Section 10'))).toBeLessThan(60)
  expect(fs.readFileSync(manual).equals(original)).toBe(true)
  await app.close()
})
