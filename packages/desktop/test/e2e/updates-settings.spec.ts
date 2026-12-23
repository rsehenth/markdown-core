import { expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from 'playwright'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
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

test('the localized manual DEB flow preserves edits during ordinary quit', async() => {
  const document = test.info().outputPath('manual-deb.md')
  const original = 'Documento original\n'
  const modified = 'Documento local para teste'
  await mkdir(path.dirname(document), { recursive: true })
  await writeFile(document, original)
  const { app, page } = await launchElectron([document], { preferences: { language: 'pt', autoSave: false } })
  try {
    await waitForEditor(page)
    const editor = page.locator('[contenteditable="true"][role="textbox"]').first()
    await expect(editor).toContainText(original.trim())
    await editor.fill(modified)
    await expect(editor).toContainText(modified)
    const settings = await openUpdates(app, page, 'Atualizações')
    await expect(settings.getByRole('button', { name: 'Verificar atualizações' })).toBeDisabled()
    await expect(settings.getByRole('switch', { name: 'Verificar atualizações automaticamente' })).not.toBeChecked()
    const gate = process.platform === 'darwin'
      ? 'As atualizações de produção para macOS estão desativadas até a homologação dos pacotes assinados com Developer ID e notarizados pela Apple.'
      : 'A verificação de atualizações está indisponível nesta compilação ou distribuição.'
    await expect(settings.getByText(gate)).toBeVisible()
    await capture(settings, '02-pt-br-unpackaged.png')

    const linux: UpdateSnapshot = {
      installedVersion: '1.0.0', availableVersion: '1.1.0', platform: 'linux', arch: 'x64', kind: 'deb',
      phase: 'downloading', lastChecked: null, notes: 'Novidades da versão de teste.',
      manifestVerified: true, integrityVerified: false, percent: 42, error: null
    }
    await app.evaluate(({ BrowserWindow }, update) => {
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send('mt::updates::state', update)
    }, linux)
    await expect(settings.getByText('Linux · x64', { exact: true })).toBeVisible()
    await expect(settings.getByText('DEB', { exact: true })).toBeVisible()
    await expect(settings.getByRole('progressbar', { name: 'Progresso do download' })).toHaveAttribute('value', '42')
    await expect(settings.getByText(/Feche o Markdown Core e abra o arquivo DEB verificado/)).toBeVisible()
    await expect(settings.getByRole('button', { name: 'Mostrar download verificado' })).toHaveCount(0)

    await app.evaluate(({ BrowserWindow, dialog }, update) => {
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send('mt::updates::state', update)
      const audit = { buttons: [] as string[] }
      Object.assign(globalThis, { debQuitAudit: audit })
      dialog.showMessageBox = async(windowOrOptions: Electron.BaseWindow | Electron.MessageBoxOptions, options?: Electron.MessageBoxOptions) => {
        audit.buttons = (options ?? windowOrOptions as Electron.MessageBoxOptions).buttons ?? []
        return { response: 2, checkboxChecked: false }
      }
    }, { ...linux, phase: 'ready', integrityVerified: true, percent: 100 })
    await expect(settings.getByRole('button', { name: 'Mostrar download verificado' })).toBeVisible()
    await expect(settings.getByRole('button', { name: 'Instalar atualização' })).toHaveCount(0)
    await app.evaluate(({ app }) => { app.quit() })
    await expect.poll(() => app.evaluate(() =>
      (globalThis as unknown as { debQuitAudit: { buttons: string[] } }).debQuitAudit.buttons
    )).toEqual(['Salvar', 'Não Salvar', 'Cancelar'])
    await expect(editor).toContainText(modified)
    expect(await readFile(document, 'utf8')).toBe(original)

    const closed = app.waitForEvent('close')
    await app.evaluate(({ app, dialog }) => {
      dialog.showMessageBox = async() => ({ response: 0, checkboxChecked: false })
      setTimeout(() => app.quit(), 0)
    })
    await closed
    expect((await readFile(document, 'utf8')).trimEnd()).toBe(modified)
  } finally {
    await app.close()
  }
})

test('the Settings renderer exposes a verified update and dispatches the explicit install action', async() => {
  const { app, page } = await launchElectron([], { preferences: { language: 'en' } })
  try {
    const fixture: UpdateSnapshot = {
      installedVersion: '1.0.0', availableVersion: '1.1.0', platform: 'win32', arch: 'x64', kind: 'nsis', phase: 'ready',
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
    await expect(settings.getByText('Windows · x64', { exact: true })).toBeVisible()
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
