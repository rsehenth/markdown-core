import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import en from '../../static/locales/en.json'
import { version } from '../../package.json'
import {
  expectNoRendererErrors,
  launchElectron,
  launchWithMarkdown,
  waitForEditor,
  waitForMenuReady
} from './helpers'

// Set MC_SCREENSHOTS to a directory to keep the images for visual review.
const shot = async(page: Page, name: string): Promise<void> => {
  const directory = process.env.MC_SCREENSHOTS
  if (!directory) return
  mkdirSync(directory, { recursive: true })
  await page.waitForTimeout(400)
  await page.screenshot({ path: join(directory, `${name}.png`) })
}

const temporary: string[] = []
const scratch = (): string => {
  const directory = mkdtempSync(join(tmpdir(), 'mc-welcome-'))
  temporary.push(directory)
  return directory
}
test.afterAll(() =>
  temporary.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true }))
)

const stored = (directory: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(directory, 'preferences.json'), 'utf8'))

const dismissed = (directory: string): Record<string, unknown> =>
  JSON.parse(readFileSync(join(directory, 'welcome-state.json'), 'utf8'))

const clickHelpItem = (app: ElectronApplication, label: string): Promise<void> =>
  app.evaluate(({ Menu, BrowserWindow }, text) => {
    const menu = Menu.getApplicationMenu()
    const item = menu?.items
      .flatMap((top) => top.submenu?.items ?? [])
      .find((candidate) => candidate.label === text)
    if (!item) throw new Error(`Menu item not found: ${text}`)
    const win = BrowserWindow.getAllWindows()[0]
    item.click(undefined, win, win.webContents)
  }, label)

test('a new profile is welcomed once, keeps its choices and can reopen the guide', async() => {
  const userDataDir = scratch()
  const options = { userDataDir, freshProfile: true, suppressErrorDialog: true }
  let { app, page } = await launchElectron([], options)
  try {
    const dialog = page.locator('.welcome-dialog')
    await expect(dialog).toBeVisible()
    // A saved file behind the guide: closing it untouched must not ask to save.
    expect(readFileSync(join(userDataDir, 'Welcome.md'), 'utf8')).toContain('# Welcome to Markdown Core')
    await expect(page.locator('.mu-editor')).toContainText('Welcome to Markdown Core')
    // The guide follows the system language, so drive it by stable attributes.
    await shot(page, 'welcome-1-intro')
    const next = dialog.locator('[data-action="welcome-next"]')
    await next.click()
    await dialog.locator('[data-appearance="light"]').click()
    await shot(page, 'welcome-2-appearance-light')
    await dialog.locator('[data-appearance="dark"]').click()
    await expect.poll(() => stored(userDataDir).theme).toBe('dark')
    await shot(page, 'welcome-2-appearance-dark')
    await next.click()
    await dialog.locator('[data-preference="sourceCodeLineNumbers"]').click()
    await shot(page, 'welcome-3-editor-dark')
    await next.click()
    await expect(dialog.locator('.pref-file-associations')).toBeVisible()
    await shot(page, 'welcome-4-files-dark')
    await next.click()
    await shot(page, 'welcome-5-guide-dark')
    await next.click()
    await shot(page, 'welcome-6-done-dark')
    await next.click()
    await expect(dialog).toBeHidden()
    await shot(page, 'welcome-document-dark')
    await expect.poll(() => dismissed(userDataDir).version).toBe(version)
    expect(stored(userDataDir)).not.toHaveProperty('fileAssociations')
    await expectNoRendererErrors(app)
    await app.close()

    ;({ app, page } = await launchElectron([], options))
    await waitForMenuReady(app)
    await page.waitForTimeout(1500)
    await expect(page.locator('.welcome-dialog')).toBeHidden()
    expect(stored(userDataDir).theme).toBe('dark')

    const language = stored(userDataDir).language as string
    const locale = JSON.parse(
      readFileSync(join(__dirname, '../../static/locales', `${language}.json`), 'utf8')
    )
    await clickHelpItem(app, locale.menu.help.welcome)
    await expect(page.locator('.welcome-dialog')).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(page.locator('.welcome-dialog')).toBeHidden()

    await clickHelpItem(app, locale.menu.help.welcome)
    await expect(page.locator('.welcome-dialog')).toBeVisible()
    // Narrow window: the dialog must stay inside it with its actions reachable.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(600, 520))
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBeLessThan(640)
    for (const control of ['[data-action="welcome-next"]', '[data-action="welcome-skip"]'])
      await expect(page.locator(control)).toBeInViewport({ ratio: 1 })
    await shot(page, 'welcome-narrow-dark')
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1200, 800))
    await page.locator('[data-step="guide"]').press('Enter')
    await page.locator('[data-action="welcome-demo"]').click()
    await expect(page.locator('.welcome-dialog')).toBeHidden()
    await waitForEditor(page)
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

// A launch from Explorer passes the document path, as here.
const content = '# My own file\n\nKeep these words.\n'

const expectUntouched = async(page: Page, file: string): Promise<void> => {
  await expect(page.locator('.mu-editor')).toContainText('Keep these words.')
  await expect(page.locator('.tabs-container > li.unsaved')).toHaveCount(0)
  expect(readFileSync(file, 'utf8')).toBe(content)
}

test('a first start with a file shows the guide over that file, without changing it', async() => {
  const userDataDir = scratch()
  const file = join(scratch(), 'mine.md')
  writeFileSync(file, content)
  const options = { userDataDir, freshProfile: true, suppressErrorDialog: true }
  let { app, page } = await launchElectron([file], options)
  try {
    const dialog = page.locator('.welcome-dialog')
    await expect(dialog).toBeVisible()
    await expect(page.locator('.mu-editor')).toContainText('Keep these words.')
    expect(existsSync(join(userDataDir, 'Welcome.md'))).toBe(false)
    // Keys typed while the guide is up never reach the document.
    await expect(dialog.locator('[data-action="welcome-next"]')).toBeFocused()
    await page.keyboard.type('stray typing')
    await expectUntouched(page, file)

    // Closed without finishing or skipping: offered again.
    await app.close()
    expect(dismissed(userDataDir)).toEqual({})
    ;({ app, page } = await launchElectron([file], options))
    await expect(page.locator('.welcome-dialog')).toBeVisible()
    await expect(page.locator('.welcome-dialog [data-step="news"]')).toHaveCount(0)
    await page.locator('[data-action="welcome-skip"]').click()
    await expect(page.locator('.welcome-dialog')).toBeHidden()
    await expect.poll(() => dismissed(userDataDir).version).toBe(version)
    await expectUntouched(page, file)
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('an existing profile is offered the guide with what is new, over its restored documents', async() => {
  const userDataDir = scratch()
  writeFileSync(join(userDataDir, 'welcome-state.json'), JSON.stringify({ version: '1.1.0' }))
  writeFileSync(
    join(userDataDir, 'preferences.json'),
    JSON.stringify({ language: 'en', theme: 'dark', followSystemTheme: false })
  )
  const options = { userDataDir, freshProfile: true, suppressErrorDialog: true }
  const file = join(scratch(), 'mine.md')
  writeFileSync(file, content)

  let { app, page } = await launchElectron([file], options)
  try {
    await expect(page.locator('.welcome-dialog')).toBeVisible()
    await app.close()

    ;({ app, page } = await launchElectron([], options))
    const dialog = page.locator('.welcome-dialog')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('[data-step="news"]')).toHaveAttribute('aria-current', 'step')
    await expect(dialog).toContainText(en.welcome.news.title.replace('{version}', version))
    await expect(dialog).toContainText(en.welcome.news.workspace)
    await expect(dialog).toContainText(en.welcome.news.updates)
    await expectUntouched(page, file)
    await shot(page, 'welcome-news-dark')
    await dialog.locator('[data-step="appearance"]').click()
    await expect(dialog.locator('[data-appearance="dark"] input')).toBeChecked()
    await dialog.locator('[data-action="welcome-skip"]').click()
    await expect(dialog).toBeHidden()
    await expect.poll(() => existsSync(join(userDataDir, 'welcome-state.json'))).toBe(true)
    expect(dismissed(userDataDir).version).toBe(version)
    expect(stored(userDataDir)).toMatchObject({ theme: 'dark', followSystemTheme: false })
    // Never the demonstration document for a profile that already existed.
    expect(existsSync(join(userDataDir, 'Welcome.md'))).toBe(false)
    await app.close()

    ;({ app, page } = await launchElectron([], options))
    await waitForMenuReady(app)
    await page.waitForTimeout(1500)
    await expect(page.locator('.welcome-dialog')).toHaveCount(0)
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('both About presentations name the owner and close from the keyboard', async() => {
  const { app, page } = await launchWithMarkdown('# About\n', {
    preferences: { language: 'en', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  try {
    await expect(page.locator('.welcome-dialog')).toHaveCount(0)
    // The file the windows use as their icon (the "M" mark) must load.
    const iconMissing = await app.evaluate(({ nativeImage }) => {
      const { __static } = globalThis as unknown as { __static: string }
      const icon = process.platform === 'win32' ? 'icon.ico' : 'logo-96px.png'
      return nativeImage.createFromPath(`${__static}/${icon}`).isEmpty()
    })
    expect(iconMissing).toBe(false)
    // macOS lists About in the application menu instead of Help.
    const about = process.platform === 'darwin' ? en.menu.marktext.about : en.menu.help.about
    await clickHelpItem(app, about)
    const dialog = page.locator('.about-dialog')
    const close = dialog.locator('[data-action="close-about"]')
    await expect(dialog).toContainText('Lucas Sehnem')
    // Upstream notices ship as files in resources/licenses, not on screen.
    await expect(dialog).not.toContainText('MarkText')
    await expect(close).toBeFocused()
    await shot(page, 'about-window-light')
    await page.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await clickHelpItem(app, about)
    await close.click()
    await expect(dialog).toBeHidden()

    const opened = app.waitForEvent('window')
    await page.evaluate(() => window.electron.ipcRenderer.send('mt::open-setting-window'))
    const settings = await opened
    await settings.locator('.pref-sidebar').getByText(en.preferences.categories.about, { exact: true }).click()
    await expect(settings.locator('body')).toContainText('Lucas Sehnem')
    await expect(settings.locator('body')).not.toContainText('MarkText')
    await shot(settings, 'about-settings-light')
    await expectNoRendererErrors(app)
  } finally {
    await app.close()
  }
})

test('the toolbar print button prints the live document through the system dialog', async() => {
  const textFile = join(scratch(), 'notes.txt')
  writeFileSync(textFile, '# literal heading\n<b>literal tag</b>\n')
  for (const [file, expected] of [
    [undefined, 'Unsaved words'],
    [textFile, '<b>literal tag</b>']
  ] as const) {
    const launched = file
      ? await launchElectron([file], { preferences: { language: 'en' }, suppressErrorDialog: true })
      : await launchWithMarkdown('# Saved heading\n', {
        preferences: { language: 'en' },
        suppressErrorDialog: true
      })
    const { app, page } = launched
    try {
      await waitForMenuReady(app)
      const button = page.locator('[data-action="print"]')
      await expect(button).toBeEnabled()
      // Never reach a physical printer: record what would have been sent instead.
      await app.evaluate(({ BrowserWindow }) => {
        const target = globalThis as unknown as { __prints: unknown[] }
        target.__prints = []
        for (const window of BrowserWindow.getAllWindows()) {
          const contents = window.webContents
          contents.print = ((options: unknown, done?: (ok: boolean, reason: string) => void) => {
            contents
              .executeJavaScript('document.querySelector(".print-container")?.textContent')
              .then((text) => {
                target.__prints.push({ options, text })
                done?.(true, '')
              })
          }) as typeof contents.print
        }
      })
      if (!file) {
        await waitForEditor(page)
        await page.locator('.ag-atx-line, .mu-atxheading-content, h1').first().click()
        await page.keyboard.press('End')
        await page.keyboard.type(' Unsaved words')
      }
      await shot(page, file ? 'toolbar-text-file' : 'toolbar-markdown')
      await button.press('Enter')
      await page.locator('.print-settings-dialog .button-primary').click()
      const prints = (): Promise<Array<{ options: object, text: string }>> =>
        app.evaluate(() => (globalThis as unknown as { __prints: [] }).__prints)
      await expect.poll(async() => (await prints()).length).toBe(1)
      const [{ options, text }] = await prints()
      expect(options).not.toHaveProperty('silent')
      expect(text).toContain(expected)
      await expectNoRendererErrors(app)
    } finally {
      await app.close()
    }
  }
})
