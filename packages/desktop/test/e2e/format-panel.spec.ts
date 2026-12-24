import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { expectClipboardUntouched, fenceClipboard } from './clipboardFence'
import { clickMenuById, launchElectron } from './helpers'

// Set STAGE11C_SHOTS to a directory to keep screenshots of the run.
const shots = process.env.STAGE11C_SHOTS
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

const BODY = '# Draft\n\nalpha beta gamma\n\nsecond line\n'

test('Stage 11C: formatting side panel', async() => {
  test.setTimeout(240_000)
  const demo = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11c-'))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11c-profile-'))
  const write = (name: string, content: string): string => {
    const file = path.join(demo, name)
    fs.writeFileSync(file, content)
    return file
  }
  const draft = write('Draft.md', BODY)
  const windows = write('Windows.md', '﻿# Notes\r\n\r\nalpha beta gamma\r\n')
  const plain = [
    write('notes.txt', '﻿First line\r\nSecond line\r\n'),
    write('app.ini', '[server]\r\nport=8080\r\n'),
    write('tool.cfg', 'retries = 3\n'),
    write('proxy.conf', 'listen 8080;\n'),
    write('service.log', '2026-01-10 08:00:01 INFO started\n')
  ]
  const originals = [windows, ...plain].map((file) => fs.readFileSync(file))

  const { app, page } = await launchElectron([draft, windows, ...plain], {
    userDataDir,
    preferences: { language: 'en', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await fenceClipboard(app, page)
  await resize(app, 1400, 900)

  const tab = (name: string) => page.locator('.editor-tabs li[data-id]').filter({ hasText: name })
  const panel = page.locator('#format-panel')
  const toggle = page.locator('[data-action="format-panel"]')
  const button = (type: string) => panel.locator(`button[data-format="${type}"]`)
  const control = (name: string) => panel.locator(`[data-option="${name}"]`)
  const paragraph = (index: number) => page.locator('.editor-component p.mu-paragraph').nth(index)
  const selection = () => page.evaluate(() => window.getSelection()!.toString())

  // Saving through the menu is the only way the test reads the document back.
  const expectSaved = async(file: string, content: string | RegExp): Promise<void> => {
    await expect.poll(async() => {
      await clickMenuById(app, 'fileSaveMenuItem')
      await page.waitForTimeout(150)
      const text = fs.readFileSync(file, 'utf8')
      return typeof content === 'string' ? text === content : content.test(text)
    }, { message: `${path.basename(file)} never matched ${content}` }).toBe(true)
  }
  const selectWord = async(index: number, start: number, length: number): Promise<void> => {
    await paragraph(index).click()
    await page.keyboard.press('Home')
    for (let i = 0; i < start; i++) await page.keyboard.press('ArrowRight')
    for (let i = 0; i < length; i++) await page.keyboard.press('Shift+ArrowRight')
  }
  // The engine merges edits made close together into one history entry.
  const settle = () => page.waitForTimeout(1100)
  // Muya's undo arrives through the menu accelerator, which synthetic keys do not reach.
  const undo = async(): Promise<void> => {
    await clickMenuById(app, 'undoMenuItem')
    await expectSaved(draft, BODY)
    await settle()
  }

  // Collapsed by default: no panel, and the document keeps its width.
  await tab('Draft.md').click()
  await expect(page.locator('.editor-component h1')).toContainText('Draft')
  await expect(panel).toHaveCount(0)
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  const fullWidth = (await page.locator('.document-body').boundingBox())!.width
  await shot(page, '01-collapsed-light')

  // Selection survives opening the panel and applying a format.
  await selectWord(0, 6, 4)
  expect(await selection()).toBe('beta')
  await toggle.click()
  await expect(panel).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-pressed', 'true')
  expect(await selection()).toBe('beta')
  const docked = (await page.locator('.document-body').boundingBox())!.width
  expect(docked).toBeLessThan(fullWidth)
  // The window is on the real desktop: a physical mouse over it moves the pointer
  // away before the tooltip delay elapses, so hover until it holds.
  await expect(async() => {
    await page.mouse.move(0, 0)
    await button('strong').hover()
    await expect(page.locator('.mt-icon-tooltip')).toContainText('Bold', { timeout: 1500 })
  }).toPass({ timeout: 15_000 })
  await shot(page, '02-panel-light-tooltip')

  await settle()
  await button('strong').click()
  expect(await selection()).toContain('beta')
  await expectSaved(draft, BODY.replace('beta', '**beta**'))
  await clickMenuById(app, 'undoMenuItem')
  await expectSaved(draft, BODY)
  await clickMenuById(app, 'redoMenuItem')
  await expectSaved(draft, BODY.replace('beta', '**beta**'))
  await settle()
  await undo()

  for (const [type, marked] of [
    ['em', '*beta*'],
    ['u', '<u>beta</u>'],
    ['del', '~~beta~~'],
    ['inline_code', '`beta`'],
    ['link', '[beta]()']
  ] as const) {
    await selectWord(0, 6, 4)
    await button(type).click()
    await expectSaved(draft, BODY.replace('beta', marked))
    await settle()
    await undo()
  }

  for (const [type, expected] of [
    ['heading 2', /\n## second line\n/],
    ['heading 6', /\n###### second line\n/],
    ['ul-bullet', /\n- second line\n/],
    ['ol-bullet', /\n1\. second line\n/],
    ['ul-task', /\n- \[ \] second line\n/],
    ['blockquote', /\n> second line\n/],
    ['pre', /```/],
    ['hr', /\n(---|\*\*\*|___)\n/],
    ['mathblock', /\$\$/],
    ['html', /<div>/],
    ['front-matter', /^---\n/]
  ] as const) {
    await paragraph(1).click()
    await button(type).click()
    await expectSaved(draft, expected)
    await settle()
    await undo()
  }

  await paragraph(1).click()
  await page.keyboard.press('End')
  await button('image').click()
  await expectSaved(draft, /!\[\]\(\)/)
  await page.keyboard.press('Escape')
  await settle()
  await paragraph(0).click()
  await undo()

  await paragraph(1).click()
  await button('table').click()
  await expect(page.locator('.el-dialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.el-dialog')).toBeHidden()

  // The panel puts itself away from its own header, and the title bar brings it back.
  const hide = panel.locator('[data-action="hide-format-panel"]')
  await selectWord(0, 6, 4)
  await hide.click()
  await expect(panel).toHaveCount(0)
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  expect(await selection()).toBe('beta')
  expect((await page.locator('.document-body').boundingBox())!.width).toBeCloseTo(fullWidth, 0)
  await shot(page, '02b-hidden-again')
  await toggle.click()
  await panel.evaluate((element) => { element.scrollTop = element.scrollHeight })
  await expect(hide).toBeInViewport()
  await panel.evaluate((element) => { element.scrollTop = 0 })
  await hide.focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveCount(0)
  await expect(toggle).toBeFocused()
  await toggle.click()
  await expect(panel).toBeVisible()

  // Markdown has no paragraph alignment: shown, disabled and explained.
  for (const type of ['align-left', 'align-center', 'align-right']) {
    await expect(button(type)).toBeDisabled()
  }
  await expect(panel).toContainText('Markdown has no paragraph alignment')

  // Keyboard: opening moves focus into the panel, Enter formats, Escape returns.
  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(panel).toHaveCount(0)
  await selectWord(0, 6, 4)
  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(button('strong')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(button('em')).toBeFocused()
  await page.keyboard.press('Enter')
  await expectSaved(draft, BODY.replace('beta', '*beta*'))
  // The engine's floating toolbar stays by the selection, not over the title bar.
  await expect.poll(async() => (await page.locator('.mu-format-picker').boundingBox())!.y).toBeGreaterThan(60)
  await shot(page, '03-keyboard-focus')
  await page.keyboard.press('Escape')
  await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.editor-component'))).toBe(true)
  await settle()
  await undo()

  // Encoding and line endings survive formatting, saving and undo.
  await tab('Windows.md').click()
  await expect(page.locator('.editor-component h1')).toContainText('Notes')
  await selectWord(0, 6, 4)
  await settle()
  await button('strong').click()
  await expectSaved(windows, '﻿# Notes\r\n\r\nalpha **beta** gamma\r\n')
  await clickMenuById(app, 'undoMenuItem')
  await expectSaved(windows, originals[0]!.toString('utf8'))

  // Appearance controls change the view and never the file.
  await tab('Draft.md').click()
  const editorFont = () =>
    page.locator('.mu-editor').first().evaluate((element) => getComputedStyle(element).fontSize)
  expect(await editorFont()).toBe('16px')
  await control('fontSize').locator('.el-input-number__increase').click()
  await expect.poll(editorFont).toBe('17px')
  await control('editorFontFamily').click()
  await page.getByRole('option', { name: 'Consolas', exact: true }).click()
  await expect.poll(() =>
    page.locator('.mu-editor').first().evaluate((element) => getComputedStyle(element).fontFamily)
  ).toMatch(/^"?Consolas/)
  await expect(page.getByRole('option', { name: 'Consolas', exact: true })).toBeHidden()
  await control('lineGuides').click()
  await expect(page.locator('.editor-with-tabs.line-guides')).toBeVisible()
  await control('lineGuides').click()
  await control('editorLineWidth').locator('input').fill('500px')
  await control('editorLineWidth').locator('input').press('Tab')
  await expect.poll(() =>
    page.locator('.mu-container').first().evaluate((element) => getComputedStyle(element).maxWidth)
  ).toBe('600px') // The column plus its 50px side padding.
  await shot(page, '04-appearance-controls')
  await control('editorLineWidth').locator('input').fill('')
  await control('editorLineWidth').locator('input').press('Tab')
  await control('documentLayout').click()
  await expect(page.getByRole('option', { name: 'Focus', exact: true })).toHaveCount(0)
  await page.getByRole('option', { name: 'Wide', exact: true }).click()
  await expect(page.locator('.editor-with-tabs.layout-wide')).toBeVisible()
  // These layouts override the maximum width: the field gives way to the explanation.
  await expect(control('editorLineWidth')).toHaveCount(0)
  await expect(panel).toContainText('Wide and Technical layouts use the full width')
  await panel.evaluate((element) => { element.scrollTop = element.scrollHeight })
  await shot(page, '05-panel-appearance-wide-layout')
  await panel.evaluate((element) => { element.scrollTop = 0 })
  await setPreference(page, { documentLayout: 'document', fontSize: 16, editorFontFamily: 'Open Sans' })
  await expectSaved(draft, BODY)

  // Reading mode: editing is off, appearance stays on.
  await page.locator('[data-mode="read"]').click()
  await expect(panel).toContainText('Reading mode: editing is off')
  for (const type of ['strong', 'heading 1', 'ul-bullet', 'table', 'image']) {
    await expect(button(type)).toBeDisabled()
  }
  await control('fontSize').locator('.el-input-number__increase').click()
  await expect.poll(editorFont).toBe('17px')
  await shot(page, '06-reading-mode')
  await setPreference(page, { fontSize: 16 })
  await page.locator('[data-mode="edit"]').click()
  await expect(button('strong')).toBeEnabled()

  // Source mode: the formatted-view buttons do not apply.
  await page.locator('[data-mode="source"]').click()
  await expect(panel).toContainText('Formatting buttons work in Edit mode')
  await expect(button('strong')).toBeDisabled()
  await expect(control('editorFontFamily')).toHaveCount(0)
  await shot(page, '07-source-mode')
  await page.locator('[data-mode="edit"]').click()
  await expect(button('strong')).toBeEnabled()

  // Plain-text and configuration files never receive Markdown syntax.
  for (const file of plain) {
    await tab(path.basename(file)).click()
    await expect(panel).toContainText('Plain-text file')
    await expect(panel.locator('button[data-format]:not(:disabled)')).toHaveCount(0)
    await expect(control('codeFontSize')).toBeVisible()
    await expect(control('editorFontFamily')).toHaveCount(0)
  }
  await page.locator('.source-code .CodeMirror-line').first().click()
  await clickMenuById(app, 'strongMenuItem')
  await page.waitForTimeout(500)
  await clickMenuById(app, 'fileSaveMenuItem')
  await page.waitForTimeout(500)
  await shot(page, '08-log-file')
  ;[windows, ...plain].forEach((file, index) => {
    expect(fs.readFileSync(file).equals(originals[index]!)).toBe(true)
  })

  // Dark theme and a right-hand outline: the panel stays outermost.
  await tab('Draft.md').click()
  await setPreference(page, { theme: 'dark', tocPosition: 'right' })
  await page.waitForTimeout(800)
  await shot(page, '09-panel-dark-outline-right')
  await setPreference(page, { theme: 'one-dark' })
  await page.waitForTimeout(800)
  await shot(page, '10-panel-one-dark')

  // Layouts: Focus hides the panel, and asking for it leaves Focus.
  for (const documentLayout of ['technical', 'wide']) {
    await setPreference(page, { documentLayout })
    await expect(panel).toBeVisible()
    await page.waitForTimeout(400)
    await shot(page, `11-layout-${documentLayout}`)
  }
  await setPreference(page, { documentLayout: 'focus' })
  await expect(panel).toHaveCount(0)
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')
  await toggle.click()
  await expect(panel).toBeVisible()
  await expect(page.locator('.editor-with-tabs.layout-document')).toBeVisible()

  // Narrow window: the panel overlays the document and yields to the find bar.
  await setPreference(page, { theme: 'light', tocPosition: 'left' })
  await resize(app, 640, 700)
  await page.waitForTimeout(800)
  const box = (await panel.boundingBox())!
  const viewport = await page.evaluate(() => innerWidth)
  expect(box.x + box.width).toBeLessThanOrEqual(viewport + 1)
  const covered = (await page.locator('.document-body').boundingBox())!
  expect(covered.x + covered.width).toBeGreaterThan(box.x + box.width - 2)
  await shot(page, '12-narrow-overlay')
  await clickMenuById(app, 'findMenuItem')
  await expect(page.locator('.search-bar')).toBeVisible()
  await expect(panel).toBeHidden()
  await page.locator('.search-bar input').first().press('Escape')
  await expect(panel).toBeVisible()
  await toggle.click()
  await expect(panel).toHaveCount(0)
  await shot(page, '13-narrow-collapsed')
  await toggle.click()
  await resize(app, 1400, 900)

  // The document notice keeps its full-width row under the document and the panel.
  await page.evaluate(() => {
    const root = document.querySelector('#app') as Element & {
      __vue_app__: {
        config: { globalProperties: { $pinia: { _s: Map<string, { currentFile: { notifications: unknown[] } }> } } }
      }
    }
    root.__vue_app__.config.globalProperties.$pinia._s.get('editor')!.currentFile.notifications.push({
      msg: 'Draft.md changed on disk.',
      showConfirm: false,
      style: 'warn',
      exclusiveType: ''
    })
  })
  const notice = (await page.locator('.editor-notifications').boundingBox())!
  const workspace = (await page.locator('.editor-with-tabs').boundingBox())!
  const side = (await panel.boundingBox())!
  expect(notice.width).toBeCloseTo(workspace.width, 0)
  expect(notice.y + notice.height).toBeCloseTo(workspace.y + workspace.height, 0)
  expect(side.y + side.height).toBeLessThanOrEqual(notice.y)
  await shot(page, '15-notice-below-panel')

  await expectClipboardUntouched(app, page)

  // The expanded state survives a restart; so does collapsing it again.
  await page.waitForTimeout(1500)
  await app.close()
  const restored = await launchElectron([draft], { userDataDir, suppressErrorDialog: true })
  await fenceClipboard(restored.app, restored.page)
  await expect(restored.page.locator('#format-panel')).toBeVisible()
  await setPreference(restored.page, { language: 'pt' })
  await expect(restored.page.locator('#format-panel')).toContainText('Aparência')
  await restored.page.waitForTimeout(800)
  await shot(restored.page, '14-panel-pt-br')
  const formatToggle = restored.page.locator('[data-action="format-panel"]')
  await expect(formatToggle).toHaveText('A')
  for (const theme of ['light', 'dark']) {
    await setPreference(restored.page, { theme })
    await restored.page.mouse.move(0, 400)
    await formatToggle.hover()
    await expect(restored.page.locator('.mt-icon-tooltip').filter({ hasText: 'Painel de formatação' })).toBeVisible()
    await shot(restored.page, `16-format-button-${theme}`)
  }
  await formatToggle.click()
  await expect(restored.page.locator('#format-panel')).toHaveCount(0)
  await expectClipboardUntouched(restored.app, restored.page)
  await restored.page.waitForTimeout(1500)
  await restored.app.close()

  const again = await launchElectron([draft], { userDataDir, suppressErrorDialog: true })
  await expect(again.page.locator('.editor-component h1')).toBeVisible()
  await expect(again.page.locator('#format-panel')).toHaveCount(0)
  await again.app.close()
})

const FORMATS = [
  '# Title', '**bold** word', '*italic* word', '~~struck~~ word', '`mono` word', '<u>under</u> word',
  '[site](https://example.com) word', '### Third', '- bullet', '1. ordered', '- [ ] task', '> quote',
  '| a    | b   |\n| ---- | --- |\n| cell | d   |', '```js\ninside\n```', 'plain words'
].join('\n\n') + '\n'

test('Stage 11C: active formatting and table insertion', async() => {
  test.setTimeout(240_000)
  const demo = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11c-'))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11c-profile-'))
  const formats = path.join(demo, 'Formats.md')
  const tableFile = path.join(demo, 'Table.md')
  fs.writeFileSync(formats, FORMATS)
  fs.writeFileSync(tableFile, '# Table\n\nbefore\n\nafter\n')

  const { app, page } = await launchElectron([formats, tableFile], {
    userDataDir,
    preferences: { language: 'en', theme: 'light', followSystemTheme: false, showFormatPanel: true },
    suppressErrorDialog: true
  })
  await fenceClipboard(app, page)
  await resize(app, 1400, 900)

  const tab = (name: string) => page.locator('.editor-tabs li[data-id]').filter({ hasText: name })
  const panel = page.locator('#format-panel')
  const button = (type: string) => panel.locator(`button[data-format="${type}"]`)
  const text = (selector: string, content: string) =>
    page.locator(`.editor-component ${selector}`).filter({ hasText: content }).first()
  // The whole set, so a highlight left over from the previous position fails too.
  const expectActive = (...types: string[]) =>
    expect.poll(() => panel.locator('button[aria-pressed="true"]').evaluateAll(
      (elements) => elements.map((element) => (element as HTMLElement).dataset.format)
    )).toEqual(types)
  const hoverTooltip = (type: string, content: string) => expect(async() => {
    await page.mouse.move(0, 0)
    await button(type).hover({ force: true })
    await expect(page.locator('.mt-icon-tooltip').filter({ hasText: content })).toBeVisible({ timeout: 1500 })
  }).toPass({ timeout: 15_000 })
  const save = async(file: string, content: RegExp): Promise<void> => {
    await expect.poll(async() => {
      await clickMenuById(app, 'fileSaveMenuItem')
      await page.waitForTimeout(150)
      return content.test(fs.readFileSync(file, 'utf8'))
    }, { message: `${path.basename(file)} never matched ${content}` }).toBe(true)
  }

  // Each caret position lights exactly its own control.
  await tab('Formats.md').click()
  for (const [selector, content, type] of [
    ['strong', 'bold', 'strong'],
    ['em', 'italic', 'em'],
    ['del', 'struck', 'del'],
    ['code', 'mono', 'inline_code'],
    ['u', 'under', 'u'],
    ['.mu-link', 'site', 'link'],
    ['h1', 'Title', 'heading 1'],
    ['h3', 'Third', 'heading 3'],
    ['li p', 'bullet', 'ul-bullet'],
    ['ol li p', 'ordered', 'ol-bullet'],
    ['li p', 'task', 'ul-task'],
    ['blockquote p', 'quote', 'blockquote']
  ] as const) {
    await text(selector, content).click()
    await expectActive(type)
  }
  await text('p.mu-paragraph', 'plain words').click()
  await expectActive()
  await text('strong', 'bold').click()
  await expectActive('strong')
  await shot(page, '16-active-bold-light')

  // Inside a table: inline formats stay, block commands are off and say why.
  await text('td, .editor-component th', 'cell').click()
  await expectActive('table')
  await expect(button('strong')).toBeEnabled()
  for (const type of ['heading 2', 'ul-bullet', 'blockquote', 'hr', 'table']) {
    await expect(button(type)).toBeDisabled()
  }
  await hoverTooltip('heading 2', 'not available at the cursor')

  // Inside a code block nothing but the code-block toggle applies.
  await text('pre', 'inside').click()
  await expectActive('pre')
  await expect(button('pre')).toBeEnabled()
  for (const type of ['strong', 'link', 'heading 2', 'ul-bullet', 'table']) {
    await expect(button(type)).toBeDisabled()
  }
  await hoverTooltip('strong', 'not available at the cursor')
  await shot(page, '17-disabled-in-code')

  // Applying and undoing from the same position updates the highlight.
  await text('p.mu-paragraph', 'plain words').click()
  await page.waitForTimeout(1100)
  await button('heading 2').click()
  await expectActive('heading 2')
  await clickMenuById(app, 'undoMenuItem')
  await expectActive()

  // Nothing carries over to Source, Reading or another document.
  await text('strong', 'bold').click()
  await expectActive('strong')
  await page.locator('[data-mode="source"]').click()
  await expectActive()
  await page.locator('[data-mode="read"]').click()
  await expectActive()
  await page.locator('[data-mode="edit"]').click()
  await text('h3', 'Third').click()
  await expectActive('heading 3')
  await setPreference(page, { theme: 'dark' })
  await page.waitForTimeout(800)
  await shot(page, '18-active-heading-dark')
  await setPreference(page, { theme: 'light' })
  await clickMenuById(app, 'fileSaveMenuItem')

  // Accepting the dialog really inserts the table, below the paragraph.
  await tab('Table.md').click()
  await text('p.mu-paragraph', 'before').click()
  await expectActive()
  await page.keyboard.press('End')
  await button('table').click()
  await page.locator('.el-dialog .el-button--primary').click()
  await expect(page.locator('.editor-component table')).toHaveCount(1)
  await expectActive('table')
  await page.keyboard.type('Name')
  await page.keyboard.press('Tab')
  await page.keyboard.type('Value')
  const inserted = /^# Table\n\nbefore\n\n\| Name +\| Value +\| +\|\n\|[-| ]+\|\n(\|[ |]+\|\n){3}\nafter\n$/
  await save(tableFile, inserted)
  const saved = fs.readFileSync(tableFile, 'utf8')
  await shot(page, '19-table-inserted')
  await expectClipboardUntouched(app, page)
  await page.waitForTimeout(1500)
  await app.close()

  // Reopened: the same table, still editable, and saving it changes nothing else.
  const restored = await launchElectron([tableFile], { userDataDir, suppressErrorDialog: true })
  await fenceClipboard(restored.app, restored.page)
  const cells = restored.page.locator('.editor-component table').locator('td, th')
  await expect(cells).toHaveCount(12)
  await expect(cells.nth(0)).toContainText('Name')
  await expect(cells.nth(1)).toContainText('Value')
  expect(fs.readFileSync(tableFile, 'utf8')).toBe(saved)
  await cells.nth(3).click()
  await restored.page.keyboard.type('one')
  await expect.poll(async() => {
    await clickMenuById(restored.app, 'fileSaveMenuItem')
    await restored.page.waitForTimeout(150)
    return /\| Name +\| Value +\| +\|\n\|[-| ]+\|\n\| one +\|/.test(fs.readFileSync(tableFile, 'utf8'))
  }).toBe(true)
  expect(fs.readFileSync(tableFile, 'utf8')).toMatch(/^# Table\n\nbefore\n\n\|[\s\S]+\|\n\nafter\n$/)
  await expectClipboardUntouched(restored.app, restored.page)
  await restored.page.waitForTimeout(1500)
  await restored.app.close()
})
