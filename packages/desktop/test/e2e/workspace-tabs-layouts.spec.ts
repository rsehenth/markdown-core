import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { clickMenuById, launchElectron, sendIpcToRenderer } from './helpers'

// Set STAGE11A_SHOTS to a directory to keep screenshots of the run, and
// STAGE11A_DEMO to choose where the fictitious documents are written.
const shots = process.env.STAGE11A_SHOTS
const shot = async(page: Page, name: string): Promise<void> => {
  if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) })
}

const columnBox = (page: Page, selector: string) =>
  page.evaluate((target) => {
    const column = (document.querySelector(target) as Element).getBoundingClientRect()
    const area = (document.querySelector('.document-body') as Element).getBoundingClientRect()
    return { left: column.left - area.left, width: column.width, area: area.width }
  }, selector)

const chooseLayout = async(page: Page, name: string): Promise<void> => {
  await page.locator('.layout-trigger').click()
  await page.getByRole('menuitem', { name, exact: true }).click()
  await expect(page.locator('.layout-trigger')).toHaveText(name)
}

const answerDialogs = (app: ElectronApplication, response: number) =>
  app.evaluate(({ dialog }, choice) => {
    dialog.showMessageBox = async() => ({ response: choice, checkboxChecked: false })
  }, response)

const resize = (app: ElectronApplication, width: number, height: number) =>
  app.evaluate(({ BrowserWindow }, size) => {
    const [win] = BrowserWindow.getAllWindows() as [Electron.BrowserWindow]
    win.unmaximize()
    win.setSize(size.width, size.height)
  }, { width, height })

test('Stage 11A: tabs, full path and reading layouts', async() => {
  test.setTimeout(120_000)
  const demo = process.env.STAGE11A_DEMO ?? fs.mkdtempSync(path.join(os.tmpdir(), 'mc11a-'))
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc11a-profile-'))
  const write = (relative: string, content: string): string => {
    const file = path.join(demo, relative)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, content)
    return file
  }
  const report = write(
    'Projects/Reports/SystemReport.md',
    '# System Report\n\nThe nightly build finished. This paragraph is long enough to show how each layout uses the width of the window.\n\n## Checks\n\n- [x] Unit tests\n- [ ] Release notes\n\n| Service | Status |\n| --- | --- |\n| api | PASS |\n| worker | WARN |\n'
  )
  const archived = write('Archive/2025/SystemReport.md', '# Older report\n')
  const log = write(
    'Projects/Logs/service.log',
    '2026-01-10 08:00:01 INFO  service started\n2026-01-10 08:00:02 WARN  cache is cold\n2026-01-10 08:00:09 ERROR upstream timed out after 5000 ms while requesting /api/v1/reports?from=2026-01-01&to=2026-01-10\n'
  )
  const config = write('Projects/Config/app.ini', '[server]\r\nport=8080\r\n')
  const originals = [report, archived, log, config].map((file) => fs.readFileSync(file))

  const { app, page } = await launchElectron([report, archived, log, config], {
    userDataDir,
    preferences: { language: 'en', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await resize(app, 1500, 900)

  const tabs = page.locator('.editor-tabs li[data-id]')
  const tab = (name: string) => tabs.filter({ hasText: name })
  // Visible with no stored layout: that is the new default.
  await expect(tabs).toHaveCount(4)
  await expect(page.locator('.editor-tabs .file-icon')).toHaveCount(4)
  await expect(tab('SystemReport.md').locator('.tab-directory')).toHaveText(['Reports', '2025'])
  await expect(tab('service.log').locator('.tab-directory')).toHaveCount(0)

  await tab('Reports').click()
  await expect(page.locator('.title-bar .path')).toHaveAttribute('title', report)
  await expect(page.locator('.title-bar .title .segment').first()).toHaveText(path.parse(report).root.replace(/[\\/]$/, '') || '/')
  await expect(page.locator('.title-bar .title .segment').last()).toHaveText('Reports')
  await expect(page.locator('.title-bar .title .filename')).toHaveText('SystemReport.md')
  await expect(page.locator('.editor-component h1')).toContainText('System Report')
  await expect(page.locator('.status-bar .save-state')).toHaveText('Saved')
  await shot(page, '01-document-light')

  const documentColumn = await columnBox(page, '.editor-component .mu-container')
  await chooseLayout(page, 'Wide')
  const wide = await columnBox(page, '.editor-component .mu-container')
  expect(wide.width).toBeGreaterThan(documentColumn.width)
  await shot(page, '02-wide')

  await chooseLayout(page, 'Technical Editor')
  await shot(page, '02b-technical-markdown')
  expect((await columnBox(page, '.editor-component .mu-container')).left).toBeLessThan(1 + (await page.locator('.document-outline').boundingBox() as { width: number }).width)

  // Keyboard: arrows move focus without switching, Enter switches.
  await tab('Reports').focus()
  await page.keyboard.press('End')
  await expect(tab('Reports')).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('Enter')
  await expect(tab('service.log')).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.source-code .CodeMirror')).toContainText('upstream timed out')
  await expect.poll(async() => (await columnBox(page, '.source-code .CodeMirror')).left).toBeLessThan(2)
  await shot(page, '03-technical-log')

  await chooseLayout(page, 'Document')
  await expect.poll(async() => (await columnBox(page, '.source-code .CodeMirror')).left).toBeGreaterThan(20)

  // Sidebar collapse widens the document; Focus hides panels and gives them back.
  await sendIpcToRenderer(app, 'mt::set-view-layout', { showSideBar: true })
  await expect(page.locator('.side-bar')).toBeVisible()
  await tab('Reports').click()
  await chooseLayout(page, 'Focus')
  await expect(page.locator('.side-bar')).toBeHidden()
  await expect(page.locator('.document-outline')).toBeHidden()
  await shot(page, '04-focus')
  await chooseLayout(page, 'Document')
  await expect(page.locator('.side-bar')).toBeVisible()
  await shot(page, '05-sidebar-and-outline')

  // Nothing above may have touched a byte on disk.
  ;[report, archived, log, config].forEach((file, index) => {
    expect(fs.readFileSync(file).equals(originals[index] as Buffer)).toBe(true)
  })

  // Unsaved text document: marked, and closing it asks first.
  await tab('app.ini').click()
  await page.locator('.source-code .CodeMirror-line').nth(1).click()
  await page.keyboard.press('End')
  await page.keyboard.type('0')
  await expect(tab('app.ini')).toHaveClass(/unsaved/)
  await answerDialogs(app, 2)
  await tab('app.ini').focus()
  await page.keyboard.press('Delete')
  await page.waitForTimeout(500)
  await expect(tabs).toHaveCount(4)
  expect(fs.readFileSync(config).equals(originals[3] as Buffer)).toBe(true)

  // Untitled documents get a label instead of an invented path.
  await page.locator('.editor-tabs .new-file').click()
  await expect(tabs).toHaveCount(5)
  await expect(page.locator('.title-bar .title .segment')).toHaveCount(0)
  await expect(page.locator('.title-bar .title .unsaved-hint')).toContainText('Not saved to disk')
  await expect(page.locator('.status-bar .save-state')).toHaveText('Not saved to disk')
  await shot(page, '06-untitled-and-unsaved')

  await page.evaluate(() => window.electron.ipcRenderer.send('mt::set-user-preference', { theme: 'dark', followSystemTheme: false }))
  await tab('Reports').click()
  await page.waitForTimeout(800)
  await shot(page, '07-document-dark')

  await resize(app, 560, 700)
  await page.waitForTimeout(800)
  await shot(page, '08-narrow-dark')
  await expect(page.locator('.title-bar .title .filename')).toBeInViewport()
  const rootCut = () => page.locator('.title-bar .title .segment.root')
    .evaluate((element) => element.scrollWidth > element.clientWidth)
  expect(await rootCut()).toBe(false)
  await expect(tab('Reports')).toBeInViewport()
  await expect(page.locator('.tool-button[data-action="save"]')).toBeHidden()
  await page.locator('.tool-button[data-action="file-menu"]').click()
  for (const name of ['New document', 'Open file', 'Save', 'Print'])
    await expect(page.getByRole('menuitem', { name })).toBeVisible()
  await shot(page, '08b-narrow-file-menu')
  await page.getByRole('menuitem', { name: 'New document' }).click()
  await expect(tabs).toHaveCount(6)
  await tab('Reports').click()

  await chooseLayout(page, 'Wide')
  await resize(app, 1500, 900)
  await page.evaluate(() => window.electron.ipcRenderer.send('mt::set-user-preference', { language: 'pt' }))
  await expect(page.locator('.layout-trigger')).toHaveText('Amplo')
  await shot(page, '09-wide-dark-pt-br')
  const openNames = await tabs.locator('.tab-name').allTextContents()
  await page.waitForTimeout(2000)
  // End the process without the quit prompt, as a crash would: drafts must survive.
  await app.close()

  // Session restore brings back tabs, unsaved text and the chosen layout.
  const restored = await launchElectron([], { userDataDir, suppressErrorDialog: true })
  await expect(restored.page.locator('.editor-tabs .tab-name')).toHaveText(openNames)
  await expect(restored.page.locator('.editor-tabs li.unsaved')).toContainText(['app.ini'])
  await expect(restored.page.locator('.layout-trigger')).toHaveText('Amplo')
  await shot(restored.page, '10-restored')

  // The same setting lives in Preferences and both windows stay in step.
  const opened = restored.app.waitForEvent('window')
  await restored.page.locator('[data-action="settings"]').click()
  const settings = await opened
  await settings.getByText('Aparência', { exact: true }).first().click()
  const setting = settings.locator('#setting-documentLayout')
  await setting.scrollIntoViewIfNeeded()
  await expect(setting).toContainText('Layout do documento')
  await shot(settings, '11-preferences-pt-br')
  await setting.locator('.el-select').click()
  await settings.getByRole('option', { name: 'Documento', exact: true }).click()
  await expect(restored.page.locator('.layout-trigger')).toHaveText('Documento')

  // A hidden tab bar stays hidden, including when the app is started by opening a file.
  await settings.close()
  await clickMenuById(restored.app, 'tabBarMenuItem')
  await expect(restored.page.locator('.editor-tabs')).toBeHidden()
  await restored.page.waitForTimeout(1000)
  await restored.app.close()

  const reopened = await launchElectron([report], { userDataDir, suppressErrorDialog: true })
  await expect(reopened.page.locator('.title-bar .title .filename')).toHaveText('SystemReport.md')
  await expect(reopened.page.locator('.editor-tabs')).toBeHidden()
  await clickMenuById(reopened.app, 'tabBarMenuItem')
  await expect(reopened.page.locator('.editor-tabs')).toBeVisible()
  await reopened.app.close()
})
