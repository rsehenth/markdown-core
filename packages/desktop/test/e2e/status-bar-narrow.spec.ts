import { expect, test } from '@playwright/test'
import * as path from 'node:path'
import { launchWithMarkdown, sendIpcToRenderer } from './helpers'

// Set STAGE11A_SHOTS to a directory to keep the screenshots of a run.
const shots = process.env.STAGE11A_SHOTS

// Worst case on purpose: the longest save state and layout name, in Portuguese.
test('the status bar fits normal and narrow windows, with and without the side bar', async() => {
  const { app, page } = await launchWithMarkdown('# Title\n\nText.\n', {
    preferences: { language: 'pt', documentLayout: 'technical' },
    suppressErrorDialog: true
  })
  await page.locator('.editor-tabs .new-file').click()
  const bar = page.locator('.status-bar')
  const saveState = bar.locator('.state-label')
  await expect(saveState).toHaveText('Não salvo em disco')

  // How far anything reaches past the visible part of the bar.
  const overflow = () => bar.evaluate((element) => {
    const box = element.getBoundingClientRect()
    const items = [...element.children].filter((child) => child.getClientRects().length)
    return Math.round(Math.max(
      box.right - innerWidth,
      element.scrollWidth - element.clientWidth,
      ...items.map((child) => child.getBoundingClientRect().right - box.right)
    ))
  })

  for (const width of [1500, 560]) {
    for (const showSideBar of [true, false]) {
      const name = `${width === 560 ? 'narrow' : 'normal'}-sidebar-${showSideBar ? 'open' : 'closed'}`
      await app.evaluate(({ BrowserWindow }, size) => {
        const [win] = BrowserWindow.getAllWindows() as [Electron.BrowserWindow]
        win.unmaximize()
        win.setSize(size, 700)
      }, width)
      await sendIpcToRenderer(app, 'mt::set-view-layout', { showSideBar })
      await expect(page.locator('.side-bar'))[showSideBar ? 'toBeVisible' : 'toBeHidden']()

      await expect.poll(overflow, { message: name }).toBeLessThanOrEqual(0)
      expect(await saveState.evaluate((el) => el.scrollWidth - el.clientWidth), name).toBeLessThanOrEqual(0)
      await expect(bar.locator('.layout-trigger')).toBeInViewport()
      await expect(bar.locator('.document-statistics-trigger')).toBeInViewport()
      // Narrow title bars give the room to the name; the status bar already says it is not saved.
      const titleName = page.locator('.title-bar .title .filename')
      await expect(page.locator('.title-bar .unsaved-hint'))[width === 560 ? 'toBeHidden' : 'toBeVisible']()
      expect(await titleName.evaluate((el) => el.scrollWidth - el.clientWidth), name).toBeLessThanOrEqual(0)
      // Normal windows keep everything in the bar itself.
      if (width === 1500) {
        await expect(bar.locator('.file-format')).toBeVisible()
        await expect(bar.locator('.line-count')).toBeVisible()
        await expect(bar.locator('.layout-trigger')).toHaveText('Editor técnico')
      }
      if (shots) await page.screenshot({ path: path.join(shots, `12-status-${name}.png`) })
    }
  }

  // Narrowest case: what left the bar is one keyboard focus away, and the layout menu still works.
  await sendIpcToRenderer(app, 'mt::set-view-layout', { showSideBar: true })
  await expect(bar.locator('.line-count')).toBeHidden()
  await bar.locator('.document-statistics-trigger').focus()
  const details = page.locator('.document-statistics-popover')
  await expect(details).toContainText('Markdown · UTF-8')
  await expect(details).toContainText('Linhas: 1')
  if (shots) await page.screenshot({ path: path.join(shots, '12-status-narrow-details.png') })
  // The statistics button cycles its metric on click; the longest label must fit too.
  const statistics = bar.locator('.document-statistics-trigger')
  for (let clicks = 0; clicks < 3; clicks++) await statistics.click()
  await expect(statistics).toContainText('Caracteres (com espaços)')
  await expect.poll(overflow, { message: 'longest metric' }).toBeLessThanOrEqual(0)
  await page.mouse.move(5, 300)

  await bar.locator('.layout-trigger').click()
  await expect(page.getByRole('menuitem', { name: 'Documento', exact: true })).toBeVisible()
  await app.close()
})
