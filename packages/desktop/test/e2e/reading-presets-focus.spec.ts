import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { expectClipboardUntouched, fenceClipboard } from './clipboardFence'
import { clickMenuById, launchElectron, openViaDialog } from './helpers'

// Set STAGE11D_SHOTS to a directory to keep screenshots of the run.
const shots = process.env.STAGE11D_SHOTS
const shot = async(page: Page, name: string): Promise<void> => {
  if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) })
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

const LONG = '# Manual\n\n' + Array.from({ length: 40 }, (_, i) =>
  `## Section ${i + 1}\n\nParagraph ${i + 1} explains the step in enough words to wrap across the column and give the reader something to follow while scrolling.\n\n- first item\n- second item\n`
).join('\n')

// What a preset is allowed to change, as the browser computes it.
const presentation = (page: Page) =>
  page.evaluate(() => {
    const style = (selector: string) => getComputedStyle(document.querySelector(selector)!)
    const paragraph = style('.mu-container p.mu-paragraph')
    const column = style('.mu-container')
    return {
      size: style('.mu-editor').fontSize,
      spacing: paragraph.marginTop,
      padding: column.paddingRight,
      width: column.maxWidth,
      background: style('.editor-with-tabs').backgroundColor,
      color: column.color
    }
  })

test('Stage 11D: reading presets, focus reading and reading position', async() => {
  test.setTimeout(300_000)
  const demo = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11d-'))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11d-profile-'))
  const manual = path.join(demo, 'Manual.md')
  const notes = path.join(demo, 'notes.txt')
  fs.writeFileSync(manual, LONG)
  fs.writeFileSync(notes, Array.from({ length: 200 }, (_, i) => `line ${i + 1}`).join('\r\n'))
  const originals = [manual, notes].map((file) => fs.readFileSync(file))
  const saved = () =>
    JSON.parse(fs.readFileSync(path.join(userDataDir, 'preferences.json'), 'utf8'))

  let { app, page } = await launchElectron([manual, notes], {
    userDataDir,
    preferences: { language: 'en', theme: 'light', followSystemTheme: false, showFormatPanel: true },
    suppressErrorDialog: true
  })
  await fenceClipboard(app, page)
  await resize(app, 1400, 900)

  const tab = (name: string) => page.locator('.editor-tabs li[data-id]').filter({ hasText: name })
  const panel = () => page.locator('#format-panel')
  const preset = (name: string) => panel().locator(`[data-preset="${name}"]`)
  const scroller = () => page.locator('.editor-component')
  const scrollTop = () => scroller().evaluate((element) => element.scrollTop)

  await tab('Manual.md').click()
  await expect(page.locator('.editor-component h1')).toContainText('Manual')

  // An untouched profile is Custom and keeps the appearance it had.
  await expect(preset('custom')).toBeChecked()
  const original = await presentation(page)
  expect(original.size).toBe('16px')
  expect(original.padding).toBe('50px')
  await shot(page, '01-custom-default')

  for (const [name, size, padding, width] of [
    ['comfortable', '17px', '50px', '860px'],
    ['compact', '14px', '32px', '1100px'],
    ['extended', '19px', '64px', '740px'],
    ['technical', '15px', '40px', '1060px']
  ] as const) {
    await preset(name).check()
    await expect(preset(name)).toBeChecked()
    await expect.poll(() => presentation(page)).toMatchObject({
      size, padding, width, background: original.background, color: original.color
    })
    await panel().evaluate((element) => { element.scrollTop = 0 })
    await shot(page, `02-preset-${name}`)
  }
  expect(saved().documentLayout ?? 'document').toBe('document')
  expect(saved().theme).toBe('light')

  // Custom brings back exactly what was there before the first preset.
  await preset('custom').check()
  await expect.poll(() => presentation(page)).toEqual(original)

  // Editing one value of a preset makes it Custom, and that becomes what Custom restores.
  await preset('compact').check()
  await panel().locator('[data-option="fontSize"] .el-input-number__increase').click()
  await expect(preset('custom')).toBeChecked()
  await preset('comfortable').check()
  await preset('custom').check()
  await expect.poll(() => presentation(page)).toMatchObject({ size: '15px', padding: '32px' })
  await setPreference(page, {
    fontSize: 16, lineHeight: 1.6, paragraphSpacing: 0.5, pageMargin: 50,
    editorLineWidth: '', codeFontSize: 14, editorFontFamily: 'Open Sans'
  })
  await expect.poll(() => presentation(page)).toEqual(original)

  // Wide keeps the whole width under a preset; the dark theme keeps its colours.
  await setPreference(page, { documentLayout: 'wide', theme: 'dark' })
  await expect.poll(async() => (await presentation(page)).background).not.toBe(original.background)
  const dark = await presentation(page)
  await preset('compact').check()
  await expect.poll(() => presentation(page)).toMatchObject({
    size: '14px', width: '100%', background: dark.background, color: dark.color
  })
  await shot(page, '03-compact-wide-dark')
  await preset('custom').check()
  await setPreference(page, { documentLayout: 'document', theme: 'light' })
  await expect.poll(() => presentation(page)).toEqual(original)

  // Advanced focus, entered with the side bar, outline, tabs and panel open.
  await clickMenuById(app, 'sideBarMenuItem')
  await expect(page.locator('.side-bar')).toBeVisible()
  const chrome = ['.side-bar', '.editor-tabs', '#format-panel', '.status-bar']
  const visibility = () => Promise.all(chrome.map((selector) => page.locator(selector).isVisible()))
  const outline = page.locator('.editor-with-tabs .container > :not(.document-body)')
  const outlineShown = () => outline.first().isVisible()
  const before = { chrome: await visibility(), outline: await outlineShown() }
  expect(before.chrome).toEqual([true, true, true, true])
  await scroller().evaluate((element) => { element.scrollTop = 1500 })
  // The guarantee: the first block reaching into view keeps its height on screen.
  const anchor = () =>
    page.evaluate(() => {
      const edge = document.querySelector('.editor-component')!.getBoundingClientRect().top
      const blocks = [...document.querySelectorAll('.mu-container > *')]
      const index = blocks.findIndex((block) => block.getBoundingClientRect().bottom > edge)
      return { index, offset: blocks[index]!.getBoundingClientRect().top - edge }
    })
  const expectKept = (kept: { index: number; offset: number }) =>
    expect.poll(() =>
      page.evaluate(({ index, offset }) => {
        const edge = document.querySelector('.editor-component')!.getBoundingClientRect().top
        const block = document.querySelectorAll('.mu-container > *')[index]!
        return Math.abs(block.getBoundingClientRect().top - edge - offset)
      }, kept)
    ).toBeLessThan(3)
  const reading = await anchor()
  const enter = page.locator('[data-action="focus-reading"]')
  const bar = page.locator('.focus-bar')
  const progress = bar.locator('[role="progressbar"]')
  // Keyboard round trip: focus lands on the exit button and returns to the entry button.
  await enter.focus()
  await page.keyboard.press('Enter')
  await expect(bar.locator('[data-action="exit-focus"]')).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(bar).toHaveCount(0)
  await expect(enter).toBeFocused()
  // The View menu holds the same entry, for windows too narrow for the button.
  await page.locator('.view-options-trigger').click()
  await page.locator('[data-action="focus-reading-menu"]').click()
  await expect(bar).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(bar).toHaveCount(0)
  await scroller().evaluate((element) => { element.scrollTop = 1500 })
  await enter.click()
  await expect(bar).toBeVisible()
  expect(await visibility()).toEqual([false, false, false, false])
  await expect(outline.first()).toBeHidden()
  await expectKept(reading)

  // Progress follows the scroll.
  await scroller().evaluate((element) => { element.scrollTop = 0 })
  await expect(progress).toHaveAttribute('aria-valuenow', '0')
  await scroller().evaluate((element) => { element.scrollTop = element.scrollHeight })
  await expect(progress).toHaveAttribute('aria-valuenow', '100')
  await scroller().evaluate((element) => { element.scrollTop = 1500 })
  await expect.poll(async() => Number(await progress.getAttribute('aria-valuenow'))).toBeGreaterThan(5)

  // Text size and preset change the view only: nothing is saved.
  const persisted = saved()
  await bar.locator('[data-action="focus-larger"]').click()
  await expect.poll(async() => (await presentation(page)).size).toBe('17px')
  await bar.locator('[data-option="focusPreset"]').selectOption('extended')
  await expect.poll(async() => (await presentation(page)).size).toBe('19px')
  await page.waitForTimeout(500)
  expect(saved()).toEqual(persisted)

  // Optional paragraph highlight: the engine's focus mode, for this view only.
  const dimmed = () =>
    page.evaluate(() => {
      const blocks = [...document.querySelectorAll('.mu-container > *')]
      return {
        lit: blocks.filter((block) => getComputedStyle(block).opacity === '1').length,
        all: blocks.length
      }
    })
  await page.locator('.editor-component p.mu-paragraph').filter({ hasText: 'Paragraph 9 ' }).click()
  await bar.locator('[data-option="focusHighlight"]').check()
  await page.locator('.editor-component p.mu-paragraph').filter({ hasText: 'Paragraph 10 ' }).click()
  await expect.poll(async() => (await dimmed()).lit).toBe(1)
  await shot(page, '04-focus-reading')
  await setPreference(page, { theme: 'dark' })
  await resize(app, 700, 800)
  await page.waitForTimeout(800)
  await shot(page, '04b-focus-reading-dark-narrow')
  await setPreference(page, { theme: 'light' })
  await resize(app, 1400, 900)
  await page.waitForTimeout(800)

  // Escape belongs to whatever is open first.
  await clickMenuById(app, 'findMenuItem')
  await expect(page.locator('.search-bar')).toBeVisible()
  await page.locator('.search-bar input').first().press('Escape')
  await expect(page.locator('.search-bar')).toBeHidden()
  await expect(bar).toBeVisible()
  await page.locator('.editor-component p.mu-paragraph').filter({ hasText: 'Paragraph 10 ' }).click()
  await clickMenuById(app, 'tableMenuItem')
  await expect(page.locator('.el-dialog:visible')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.el-dialog:visible')).toHaveCount(0)
  await expect(bar).toBeVisible()

  // Leaving restores the interface, the typography and the place in the text.
  await scroller().evaluate((element) => { element.scrollTop = 1500 })
  const leaving = await anchor()
  await page.keyboard.press('Escape')
  await expect(bar).toHaveCount(0)
  expect({ chrome: await visibility(), outline: await outlineShown() }).toEqual(before)
  await expect.poll(() => presentation(page)).toEqual(original)
  await expect(page.locator('.mu-focus-mode')).toHaveCount(0)
  await expectKept(leaving)
  expect(saved()).toEqual(persisted)

  // Reading mode has no caret: the clicked block is the highlighted one.
  await page.locator('[data-mode="read"]').click()
  await enter.click()
  await page.locator('.editor-component p.mu-paragraph').filter({ hasText: 'Paragraph 10 ' }).click()
  const litText = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.mu-container > *')]
        .filter((block) => getComputedStyle(block).opacity === '1')
        .map((block) => block.textContent!.slice(0, 13))
    )
  await expect.poll(litText).toEqual(['Paragraph 10 '])
  await page.locator('.editor-component p.mu-paragraph').filter({ hasText: 'Paragraph 11 ' }).click()
  await expect.poll(litText).toEqual(['Paragraph 11 '])
  await shot(page, '05-focus-reading-mode')
  await bar.locator('[data-action="exit-focus"]').click()
  await expect(bar).toHaveCount(0)
  await page.locator('[data-mode="edit"]').click()

  // Text files: quick size drives the code font and is undone on the way out.
  await tab('notes.txt').click()
  await enter.click()
  const codeSize = () =>
    page.locator('.source-code .CodeMirror').evaluate((element) => getComputedStyle(element).fontSize)
  const codeBefore = await codeSize()
  await bar.locator('[data-action="focus-larger"]').click()
  await expect.poll(codeSize).not.toBe(codeBefore)
  await shot(page, '06-focus-text-file')
  await page.keyboard.press('Escape')
  await expect(bar).toHaveCount(0)
  await expect.poll(codeSize).toBe(codeBefore)

  // Asking for a panel leaves the view.
  await enter.click()
  await page.locator('[data-action="format-panel"]').click()
  await expect(bar).toHaveCount(0)
  await expect(panel()).toBeVisible()

  // Reading position: closing and reopening a document returns to the same place.
  await tab('Manual.md').click()
  const close = async(name: string): Promise<void> => {
    await tab(name).hover()
    await tab(name).locator('.close-icon').click()
    await expect(tab(name)).toHaveCount(0)
  }
  const reopen = async(): Promise<void> => {
    await openViaDialog(app, page, 'mt::cmd-open-file', manual)
    await expect(page.locator('.editor-component h1')).toContainText('Manual')
  }
  await page.locator('.editor-component p.mu-paragraph').filter({ hasText: 'Paragraph 12 ' }).click()
  await scroller().evaluate((element) => { element.scrollTop = 1800 })
  await page.waitForTimeout(600)
  await close('Manual.md')
  await reopen()
  await expect.poll(async() => Math.abs((await scrollTop()) - 1800)).toBeLessThan(5)

  // Modified outside the application: opens with the new text, near the same place.
  await close('Manual.md')
  fs.writeFileSync(manual, LONG + '\nAppended outside.\n')
  await reopen()
  await expect(page.locator('.editor-component')).toContainText('Appended outside.')
  await expect.poll(async() => Math.abs((await scrollTop()) - 1800)).toBeLessThan(5)
  fs.writeFileSync(manual, originals[0]!)
  await expect(page.locator('.editor-component')).not.toContainText('Appended outside.')

  // The history survives a restart.
  await scroller().evaluate((element) => { element.scrollTop = 1800 })
  await page.waitForTimeout(600)
  await close('Manual.md')
  await page.waitForTimeout(6000)
  await expectClipboardUntouched(app, page)
  await app.close()
  ;({ app, page } = await launchElectron([notes], { userDataDir, suppressErrorDialog: true }))
  await fenceClipboard(app, page)
  await reopen()
  await expect.poll(async() => Math.abs((await scrollTop()) - 1800)).toBeLessThan(5)

  // Turned off, nothing is recalled or kept.
  await setPreference(page, { restoreReadingPosition: false })
  await page.waitForTimeout(400)
  await close('Manual.md')
  expect(await page.evaluate(() => localStorage.getItem('markdownCore.readingPositions'))).toBeNull()
  await reopen()
  await page.waitForTimeout(600)
  expect(await scrollTop()).toBe(0)

  // Nothing above wrote to the documents.
  ;[manual, notes].forEach((file, index) => {
    expect(fs.readFileSync(file).equals(originals[index]!)).toBe(true)
  })
  await expectClipboardUntouched(app, page)
  await app.close()
})

const LISTS = [
  '# Lists', 'before the lists', '- tight one\n- tight two\n    - nested tight',
  'between the lists', '1. loose one\n\n2. loose two', '- [ ] task one\n- [ ] task two', 'after the lists'
].join('\n\n') + '\n'

test('Stage 11D: presets in Preferences, and lists keep their shape', async() => {
  test.setTimeout(180_000)
  const demo = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11d-'))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11d-profile-'))
  const lists = path.join(demo, 'Lists.md')
  fs.writeFileSync(lists, LISTS)

  const { app, page } = await launchElectron([lists], {
    userDataDir,
    preferences: { language: 'en', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await fenceClipboard(app, page)
  await resize(app, 1200, 900)
  await expect(page.locator('.editor-component h1')).toContainText('Lists')

  // Top margin of each paragraph by its text, in px.
  const spacing = () =>
    page.evaluate(() =>
      Object.fromEntries(
        [...document.querySelectorAll('.mu-container p.mu-paragraph')].map((paragraph) => [
          paragraph.textContent!.trim(),
          Math.round(parseFloat(getComputedStyle(paragraph).marginTop) * 10) / 10
        ])
      )
    )
  const tight = { 'tight one': 0, 'tight two': 0, 'nested tight': 0, 'task one': 0, 'task two': 0 }
  const expected = (paragraphs: number, loose: number) => ({
    ...tight,
    'before the lists': paragraphs,
    'between the lists': paragraphs,
    'after the lists': paragraphs,
    'loose one': loose,
    'loose two': loose
  })
  const original = expected(8, 8)
  await expect.poll(spacing).toEqual(original)

  const opened = app.waitForEvent('window')
  await page.evaluate(() => window.electron.ipcRenderer.send('mt::open-setting-window'))
  const preferences = await opened
  await preferences.getByText('Appearance', { exact: true }).first().click()
  const picker = preferences.locator('#setting-readingPreset')
  await expect(picker.locator('[data-preset="custom"]')).toBeChecked()
  await expect(preferences.locator('#setting-paragraphSpacing')).toBeVisible()
  await expect(preferences.locator('#setting-pageMargin')).toBeVisible()
  await expectClipboardUntouched(app, page)
  await fenceClipboard(app, preferences)

  // Tighter spacing reaches inside lists; wider spacing stops at the list.
  await picker.locator('[data-preset="compact"]').check()
  await expect.poll(spacing).toEqual(expected(4.2, 4.2))
  await picker.locator('[data-preset="extended"]').check()
  await expect.poll(spacing).toEqual(expected(20.9, 9.5))
  await picker.scrollIntoViewIfNeeded()
  await shot(preferences, '07-preferences-appearance')
  await shot(page, '08-extended-lists')

  // The sliders are the same preferences: moving one makes the preset Custom.
  const slider = (id: string) => preferences.locator(`#setting-${id} [role="slider"]`)
  await expect(slider('paragraphSpacing')).toHaveAttribute('aria-valuenow', '1.1')
  await expect(slider('pageMargin')).toHaveAttribute('aria-valuenow', '64')
  await slider('paragraphSpacing').press('End')
  await expect.poll(spacing).toEqual(expected(38, 9.5))
  await expect(picker.locator('[data-preset="custom"]')).toBeChecked()
  await slider('pageMargin').press('Home')
  await expect.poll(() =>
    page.locator('.mu-container').first().evaluate((element) => getComputedStyle(element).paddingRight)
  ).toBe('24px')

  await picker.locator('[data-preset="compact"]').check()
  await picker.locator('[data-preset="custom"]').check()
  await expect.poll(spacing).toEqual(expected(38, 9.5))

  expect(fs.readFileSync(lists, 'utf8')).toBe(LISTS)
  await expectClipboardUntouched(app, preferences)
  await app.close()
})
