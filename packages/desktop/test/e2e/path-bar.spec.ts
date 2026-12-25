import { expect, test } from '@playwright/test'
import * as fs from 'node:fs'
import * as os from 'node:os'
import * as path from 'node:path'
import { expectClipboardUntouched, fenceClipboard } from './clipboardFence'
import { launchElectron, typeIntoEditor, waitForEditor } from './helpers'

// Set PATHBAR_SHOTS to a directory to keep screenshots of the run.
const shots = process.env.PATHBAR_SHOTS

test('the path bar follows the active tab below the status bar', async() => {
  test.setTimeout(180_000)
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-pathbar-'))
  const write = (folders: string[], name: string): string => {
    const dir = path.join(root, ...folders)
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, name)
    fs.writeFileSync(file, `# ${name}\n\ntext\n`)
    return file
  }
  const short = write(['notas'], 'Resumo.md')
  const deep = write(['projeto-ficticio-com-nome-bem-comprido', 'documentacao-interna-de-exemplo', 'versao-02'], 'relatorio-de-exemplo-com-um-nome-longo.md')

  const { app, page } = await launchElectron([short, deep], {
    preferences: { language: 'pt', theme: 'light', followSystemTheme: false },
    suppressErrorDialog: true
  })
  await fenceClipboard(app, page)
  await waitForEditor(page)

  const bar = page.locator('.path-bar')
  const title = page.locator('.title-bar .title')
  const tab = (name: string) => page.locator('.editor-tabs li[data-id]').filter({ hasText: name })
  const shot = async(name: string) => {
    await page.waitForTimeout(500)
    if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) })
  }
  const resize = async(width: number, height: number) => {
    await app.evaluate(({ BrowserWindow }, size) => {
      const [win] = BrowserWindow.getAllWindows() as [Electron.BrowserWindow]
      win.unmaximize()
      win.setSize(size.width, size.height)
    }, { width, height })
    await page.waitForTimeout(600)
  }
  const preference = (value: Record<string, unknown>) =>
    page.evaluate((v) => window.electron.ipcRenderer.send('mt::set-user-preference', v), value)
  // Status bar, then path bar, ending exactly at the bottom edge of the window.
  const expectStacked = async() => {
    const status = (await page.locator('.status-bar').boundingBox())!
    const box = (await bar.boundingBox())!
    const height = await page.evaluate(() => window.innerHeight)
    expect(status.y + status.height).toBeCloseTo(box.y, 0)
    expect(box.y + box.height).toBeCloseTo(height, 0)
    expect(status.height).toBeCloseTo(26, 0)
  }

  await resize(1200, 800)
  await tab('Resumo.md').click()
  await expect(bar).toContainText('notas')
  await expect(bar.locator('.filename')).toHaveText('Resumo.md')
  await expect(bar).toHaveAttribute('title', short)
  // The title keeps only the document name.
  await expect(title).toHaveText('Resumo.md')
  await expectStacked()
  await shot('1-light')

  await tab('relatorio-de-exemplo').click()
  await expect(bar).toContainText('versao-02')
  await expect(bar).toHaveAttribute('title', deep)
  await expectStacked()

  await preference({ theme: 'dark' })
  await shot('2-dark')

  await resize(560, 600)
  // At the minimum window width the middle folders shrink; nothing overflows.
  const fits = () => bar.evaluate((el) => el.scrollWidth <= el.clientWidth)
  await expect(bar.locator('.filename')).toBeInViewport()
  await expect(bar).toHaveAttribute('title', deep)
  await expectStacked()
  expect(await fits()).toBe(true)
  await shot('3-narrow-dark')
  // With the side bar open the column is narrower still: only root and name remain.
  await page.locator('[data-action="sidebar"]').click()
  await expect(bar.locator('.elided')).toBeVisible()
  await expect(bar.locator('.filename')).toBeInViewport()
  await expectStacked()
  expect(await fits()).toBe(true)
  await shot('3b-narrow-sidebar-dark')
  await page.locator('[data-action="sidebar"]').click()
  await preference({ theme: 'light' })
  await shot('4-narrow-light')
  await resize(1200, 800)

  // Dirty state stays in the title dot and the status bar.
  await typeIntoEditor(page, 'x')
  await expect(title.locator('.save-dot')).toHaveClass(/show/)
  await expect(page.locator('.status-bar .save-state')).toHaveClass(/unsaved/)

  // A document that was never written says so.
  await page.locator('[data-action="new"]').first().click()
  await expect(bar.locator('.unsaved-hint')).toContainText('Não salvo em disco')
  await expect(bar).not.toHaveAttribute('title', /.+/)
  await shot('5-untitled')

  // Focus layout keeps the bars; immersive reading focus hides both.
  // The pointer still rests on the New button, whose tooltip would cover the tab.
  await page.mouse.move(600, 400)
  await tab('Resumo.md').click()
  await preference({ documentLayout: 'focus' })
  await page.waitForTimeout(800)
  await expectStacked()
  await shot('6-focus-layout')
  await preference({ documentLayout: 'default' })
  const immersive = (value: boolean) => page.evaluate((on) => {
    const root = document.querySelector('#app') as Element & {
      __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, { SET_IMMERSIVE: (v: boolean) => void }> } } } }
    }
    root.__vue_app__.config.globalProperties.$pinia._s.get('layout')!.SET_IMMERSIVE(on)
  }, value)
  await immersive(true)
  await expect(bar).toHaveCount(0)
  await expect(page.locator('.status-bar')).toHaveCount(0)
  await shot('7-immersive')
  await immersive(false)
  await expect(bar).toBeVisible()

  await expectClipboardUntouched(app, page)
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
})
