import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import path from 'node:path'
import type { UpdateSnapshot } from '../../src/shared/types/updates'
import { launchElectron, waitForEditor } from './helpers'

function capture(page: Page, name: string) {
  const output = process.env.MARKDOWN_CORE_UPDATE_SCREENSHOTS
  if (output) return page.screenshot({ path: path.join(output, name), animations: 'disabled' })
}

async function openUpdates(app: ElectronApplication, editor: Page, heading: string): Promise<Page> {
  const opened = app.waitForEvent('window')
  await editor.evaluate(() => window.electron.ipcRenderer.send('mt::open-setting-window'))
  const settings = await opened
  await settings.getByText(heading, { exact: true }).click()
  await expect(settings.getByRole('heading', { name: heading })).toBeVisible()
  return settings
}

test('an unpackaged offline session can edit and displays the localized update gate', async() => {
  const { app, page } = await launchElectron([], { preferences: { language: 'pt' } })
  try {
    await waitForEditor(page)
    const editor = page.locator('[contenteditable="true"][role="textbox"]').first()
    await editor.fill('Documento local para teste')
    await expect(editor).toContainText('Documento local para teste')
    const settings = await openUpdates(app, page, 'Atualizações')
    await expect(settings.getByRole('button', { name: 'Verificar atualizações' })).toBeDisabled()
    await expect(settings.getByRole('switch', { name: 'Verificar atualizações automaticamente' })).not.toBeChecked()
    await expect(settings.getByText('As atualizações seguras estão disponíveis nas distribuições compatíveis para Windows.')).toBeVisible()
    await capture(settings, '02-pt-br-unpackaged.png')
  } finally {
    await app.close()
  }
})

test('the Settings renderer exposes a verified update and dispatches the explicit install action', async() => {
  const { app, page } = await launchElectron([], { preferences: { language: 'en' } })
  try {
    const fixture: UpdateSnapshot = {
      installedVersion: '1.0.0', availableVersion: '1.1.0', kind: 'nsis', phase: 'ready',
      lastChecked: Date.UTC(2026, 11, 22, 13, 30), manifestVerified: true, integrityVerified: true,
      percent: 100, error: null,
      notes: 'Synthetic release for Stage 08B validation.\n\nImproves local Markdown export.'
    }
    await app.evaluate(({ ipcMain }, snapshot) => {
      const calls = { count: 0 }
      Object.assign(globalThis, { updateTestCalls: calls })
      ipcMain.removeHandler('mt::updates::get')
      ipcMain.handle('mt::updates::get', () => ({ ...snapshot, integrityVerified: false }))
      ipcMain.removeHandler('mt::updates::use-download')
      ipcMain.handle('mt::updates::use-download', () => { calls.count++ })
    }, fixture)

    const settings = await openUpdates(app, page, 'Updates')
    await expect(settings.getByText('1.1.0', { exact: true })).toBeVisible()
    await expect(settings.getByRole('button', { name: 'Install update' })).toHaveCount(0)
    await app.evaluate(({ BrowserWindow }, snapshot) => {
      for (const window of BrowserWindow.getAllWindows()) {
        window.webContents.send('mt::updates::state', snapshot)
      }
    }, fixture)
    await expect(settings.getByText('Verified', { exact: true })).toHaveCount(2)
    await expect(settings.getByText(/Windows SmartScreen may show a warning/)).toBeVisible()
    await expect(settings.getByRole('switch', { name: 'Check for updates automatically' })).not.toBeChecked()
    await settings.getByText('Release notes', { exact: true }).click()
    await expect(settings.getByText('Synthetic release for Stage 08B validation.', { exact: false })).toBeVisible()
    await capture(settings, '01-en-us-verified-fixture.png')
    await settings.getByRole('button', { name: 'Install update' }).click()
    await expect.poll(() => app.evaluate(() =>
      (globalThis as unknown as { updateTestCalls: { count: number } }).updateTestCalls.count
    )).toBe(1)
  } finally {
    await app.close()
  }
})
