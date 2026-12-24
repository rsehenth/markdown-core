import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import type { Editor } from 'codemirror'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { clickMenuById, launchElectron } from './helpers'

// Set STAGE11B_SHOTS to a directory to keep screenshots of the run.
const shots = process.env.STAGE11B_SHOTS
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

const background = (page: Page, selector: string) =>
  page.locator(selector).first().evaluate((element) => getComputedStyle(element).backgroundImage)

const source = (page: Page) =>
  page.locator('.source-code .CodeMirror').evaluate((element) => {
    const cm = (element as unknown as { CodeMirror: Editor }).CodeMirror
    return {
      value: cm.getValue(),
      lineHeight: cm.defaultTextHeight(),
      wrapping: !!cm.getOption('lineWrapping'),
      secondLineHeight: (cm.heightAtLine(2, 'local') - cm.heightAtLine(1, 'local')),
      font: getComputedStyle(element).fontFamily
    }
  })

const lineNumbers = (page: Page) => page.locator('.source-code .CodeMirror-code .CodeMirror-linenumber')
const activeLine = (page: Page) => page.locator('.source-code .CodeMirror-activeline-background')

test('Stage 11B: line numbers, line guides, active line and spacing', async() => {
  test.setTimeout(150_000)
  const demo = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11b-'))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11b-profile-'))
  const write = (name: string, content: string): string => {
    const file = path.join(demo, name)
    fs.writeFileSync(file, content)
    return file
  }
  const report = write(
    'SystemReport.md',
    '# System Report\n\nThe nightly build finished. ' + 'This paragraph is long enough to wrap onto several rows. '.repeat(5) +
    '\n\n## Checks\n\n- [x] Unit tests\n- [ ] Release notes\n\n| Service | Status |\n| --- | --- |\n| api | PASS |\n\n```js\nconst retries = 3\nconst timeout = 5000\n```\n'
  )
  const log = write(
    'service.log',
    '2026-01-10 08:00:01 INFO  service started\n2026-01-10 08:00:09 ERROR upstream timed out ' + 'while requesting /api/v1/reports?from=2026-01-01 '.repeat(6) + '\n2026-01-10 08:00:12 WARN  cache is cold\n'
  )
  const ini = write('app.ini', '[server]\r\nport=8080\r\nhost=localhost\r\n')
  const notes = write('notes.txt', '﻿First line\r\nSecond line\r\n')
  const files = [report, log, ini, notes]
  const originals = files.map((file) => fs.readFileSync(file))

  const { app, page } = await launchElectron(files, {
    userDataDir,
    preferences: { language: 'en', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await resize(app, 1400, 900)
  const tab = (name: string) => page.locator('.editor-tabs li[data-id]').filter({ hasText: name })
  const option = (name: string) => page.locator(`.view-options [data-option="${name}"]`)
  const openOptions = async(): Promise<void> => {
    await page.locator('.view-options-trigger').click()
    await expect(page.locator('.view-options')).toBeVisible()
    await page.waitForTimeout(400) // Let the fade finish before any screenshot.
  }
  const closeOptions = async(): Promise<void> => {
    await page.locator('.view-options-trigger').click()
    await expect(page.locator('.view-options')).toBeHidden()
  }

  // Defaults: rendered view is unchanged, source view keeps its Stage 11A look.
  await tab('SystemReport.md').click()
  await expect(page.locator('.editor-component h1')).toContainText('System Report')
  expect(await background(page, '.mu-container p.mu-paragraph')).toBe('none')
  await shot(page, '01-rendered-defaults')
  await tab('service.log').click()
  // One number per logical line: the wrapped line's extra rows get none.
  await expect(lineNumbers(page)).toHaveText(['1', '2', '3', '4'])
  await expect(activeLine(page)).toHaveCount(1)
  expect(await background(page, '.source-code pre.CodeMirror-line')).toBe('none')
  let state = await source(page)
  expect(state.wrapping).toBe(true)
  expect(state.secondLineHeight).toBeGreaterThan(state.lineHeight * 1.9)
  expect(state.lineHeight).toBeCloseTo(14 * 1.6, 0)
  await shot(page, '02-log-defaults')

  // Guides, from the compact menu.
  // Keyboard: open into the panel, Escape hands focus back.
  await page.locator('.view-options-trigger').focus()
  await page.keyboard.press('Enter')
  // The first control is the reading preset group: focus lands on the chosen one.
  await expect(page.locator('.view-options [data-preset="custom"]')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.locator('.view-options')).toBeHidden()
  await expect(page.locator('.view-options-trigger')).toBeFocused()

  await openOptions()
  await shot(page, '03-view-menu')
  await option('lineGuides').click()
  await closeOptions()
  expect(await background(page, '.source-code pre.CodeMirror-line')).toContain('linear-gradient')
  await shot(page, '04-log-guides')

  await openOptions()
  await option('sourceCodeLineNumbers').click()
  await expect(lineNumbers(page)).toHaveCount(0)
  await shot(page, '05-log-guides-no-numbers')
  await option('sourceCodeLineNumbers').click()
  await expect(lineNumbers(page)).toHaveCount(4)

  await option('sourceCodeLineWrapping').click()
  await expect.poll(async() => (await source(page)).wrapping).toBe(false)
  state = await source(page)
  expect(state.secondLineHeight).toBeLessThan(state.lineHeight * 1.5)
  await page.waitForTimeout(400)
  await shot(page, '06-log-no-wrap')
  await option('sourceCodeLineWrapping').click()

  await option('highlightActiveLine').click()
  await expect(activeLine(page)).toHaveCount(0)
  await page.waitForTimeout(400)
  await shot(page, '06b-log-no-active-line')
  await option('highlightActiveLine').click()
  await expect(activeLine(page)).toHaveCount(1)

  // Line spacing and font: CodeMirror must measure again, or clicks land on the wrong line.
  for (let i = 0; i < 4; i++) await option('lineHeight').locator('.el-input-number__increase').click()
  await expect.poll(async() => (await source(page)).lineHeight).toBeCloseTo(14 * 2, 0)
  await option('codeFontFamily').click()
  await page.getByRole('option', { name: 'Consolas', exact: true }).click()
  await expect.poll(async() => (await source(page)).font).toMatch(/^"?Consolas/)
  await expect(page.locator('.view-options')).toBeVisible()
  await closeOptions()
  await setPreference(page, { codeFontSize: 20 })
  await expect.poll(async() => (await source(page)).lineHeight).toBeCloseTo(20 * 2, 0)
  await page.locator('.source-code .CodeMirror-line').nth(2).click()
  await expect(page.locator('.source-code .CodeMirror-activeline .CodeMirror-line')).toContainText('cache is cold')
  await shot(page, '07-log-large-type-spacing-2')
  await setPreference(page, { codeFontSize: 14, lineHeight: 1.6 })

  // Other text formats, with a selection over guides and the active line.
  await tab('app.ini').click()
  await expect(lineNumbers(page)).toHaveText(['1', '2', '3', '4'])
  await page.locator('.source-code .CodeMirror-line').nth(1).click()
  await shot(page, '08-ini-guides-active-line')
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await shot(page, '09-ini-selection')
  await tab('notes.txt').click()
  await expect(lineNumbers(page)).toHaveText(['1', '2', '3'])

  // Presentation never reaches the content: CRLF and BOM survive an edit, undo and two saves.
  expect((await source(page)).value).not.toMatch(/^\s*\d+First/)
  const save = async(expected: Buffer): Promise<void> => {
    await clickMenuById(app, 'fileSaveMenuItem')
    await expect.poll(() => fs.readFileSync(notes).equals(expected)).toBe(true)
  }
  await page.locator('.source-code .CodeMirror-line').first().click()
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await save(Buffer.from('﻿First line!\r\nSecond line\r\n'))
  await page.keyboard.press('Control+z')
  await save(originals[3] as Buffer)
  await clickMenuById(app, 'redoMenuItem')
  await expect.poll(async() => (await source(page)).value).toContain('First line!')
  await page.keyboard.press('Control+z')
  await save(originals[3] as Buffer)

  // Rendered Markdown: guides under text blocks, none on tables, no invented line numbers.
  await tab('SystemReport.md').click()
  await expect(page.locator('.editor-component h1')).toBeVisible()
  expect(await background(page, '.mu-container p.mu-paragraph')).toContain('linear-gradient')
  expect(await background(page, '.mu-container h1.mu-atx-heading')).toBe('none') // Already underlined by the theme.
  expect(await background(page, '.mu-container pre.mu-code-block code.mu-code')).toContain('linear-gradient')
  expect(await background(page, '.mu-container .mu-table-cell')).toBe('none')
  await expect(page.locator('.editor-component .CodeMirror-linenumber')).toHaveCount(0)
  await shot(page, '10-rendered-guides-light')

  // Search results stay readable on top of the guides.
  await clickMenuById(app, 'findMenuItem')
  await page.keyboard.type('paragraph')
  await expect(page.locator('.mu-container .mu-highlight').first()).toBeVisible()
  await shot(page, '10b-rendered-search')
  await page.keyboard.press('Escape')

  // Zoom scales text and guides together, and the source cursor still lands where clicked.
  const zoom = (factor: number) =>
    app.evaluate(({ BrowserWindow }, value) => {
      BrowserWindow.getAllWindows()[0]!.webContents.setZoomFactor(value)
    }, factor)
  for (const factor of [1.5, 0.8]) {
    await zoom(factor)
    await page.waitForTimeout(500)
    await shot(page, `10c-rendered-zoom-${factor * 100}`)
    await tab('service.log').click()
    await page.locator('.source-code .CodeMirror-line').nth(2).click()
    await expect(page.locator('.source-code .CodeMirror-activeline .CodeMirror-line')).toContainText('cache is cold')
    await shot(page, `10d-log-zoom-${factor * 100}`)
    await tab('SystemReport.md').click()
  }
  await zoom(1)

  await clickMenuById(app, 'sourceCodeModeMenuItem')
  await expect(page.locator('.source-code .CodeMirror')).toBeVisible()
  expect(await background(page, '.source-code pre.CodeMirror-line')).toContain('linear-gradient')
  await shot(page, '11-markdown-source-guides')
  await clickMenuById(app, 'sourceCodeModeMenuItem')
  await expect(page.locator('.source-code')).toHaveCount(0)

  // Dark themes and the other layouts.
  await setPreference(page, { theme: 'dark' })
  await page.waitForTimeout(800)
  await shot(page, '12-rendered-guides-dark')
  await tab('service.log').click()
  await page.locator('.source-code .CodeMirror-line').nth(1).click()
  await shot(page, '13-log-guides-dark')
  await setPreference(page, { theme: 'one-dark' })
  await page.waitForTimeout(800)
  await shot(page, '14-log-guides-one-dark')
  for (const [documentLayout, name] of [['wide', '15-wide'], ['technical', '16-technical'], ['focus', '17-focus']]) {
    await setPreference(page, { documentLayout })
    await page.waitForTimeout(600)
    await expect(lineNumbers(page)).toHaveCount(4)
    await shot(page, name as string)
  }

  await setPreference(page, { documentLayout: 'document', theme: 'dark' })
  await resize(app, 560, 700)
  await page.waitForTimeout(800)
  await openOptions()
  const panel = await page.locator('.view-options').boundingBox()
  const viewport = await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))
  expect(panel!.x).toBeGreaterThanOrEqual(0)
  expect(panel!.x + panel!.width).toBeLessThanOrEqual(viewport.width)
  expect(panel!.y).toBeGreaterThanOrEqual(0)
  await shot(page, '18-narrow-view-menu')
  await page.keyboard.press('Escape')
  await resize(app, 1400, 900)

  files.forEach((file, index) => {
    expect(fs.readFileSync(file).equals(originals[index] as Buffer)).toBe(true)
  })

  // Choices survive a restart, and Preferences shows the same settings.
  await setPreference(page, { theme: 'light', highlightActiveLine: false, language: 'pt' })
  await page.waitForTimeout(1500)
  await app.close()

  const restored = await launchElectron([log], { userDataDir, suppressErrorDialog: true })
  await expect(restored.page.locator('.editor-with-tabs.line-guides')).toBeVisible()
  await expect(activeLine(restored.page)).toHaveCount(0)
  const opened = restored.app.waitForEvent('window')
  await restored.page.locator('[data-action="settings"]').click()
  const settings = await opened
  await settings.getByText('Editor e leitura', { exact: true }).first().click()
  const guides = settings.locator('#setting-lineGuides')
  await guides.scrollIntoViewIfNeeded()
  await expect(guides).toContainText('Guias de linha')
  await shot(settings, '19-preferences-pt-br')
  await guides.locator('.el-switch').click()
  await expect(restored.page.locator('.editor-with-tabs.line-guides')).toHaveCount(0)
  await restored.app.close()
})
