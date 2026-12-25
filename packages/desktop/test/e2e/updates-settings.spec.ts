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

test('a background find raises one dismissible notice that leads to the update details', async() => {
  const { app, page } = await launchElectron([], { preferences: { language: 'pt', theme: 'graphite' } })
  try {
    await waitForEditor(page)
    // Stands in for the main-process side, which only a packaged build enables.
    await app.evaluate(({ ipcMain }) => {
      const audit = { pending: null as string | null, dismissed: 0 }
      Object.assign(globalThis, { noticeAudit: audit })
      ipcMain.removeHandler('mt::updates::claim-notice')
      ipcMain.handle('mt::updates::claim-notice', () => {
        const version = audit.pending
        audit.pending = null
        return version
      })
      ipcMain.removeHandler('mt::updates::dismiss-notice')
      ipcMain.handle('mt::updates::dismiss-notice', () => { audit.dismissed++ })
    })
    const found: UpdateSnapshot = {
      installedVersion: '1.0.0', availableVersion: '9.9.9', platform: 'win32', arch: 'x64', kind: 'nsis',
      phase: 'available', lastChecked: null, notes: 'Versão de teste.',
      manifestVerified: true, integrityVerified: false, percent: 0, error: null
    }
    const announce = () => app.evaluate(({ BrowserWindow }, update) => {
      (globalThis as unknown as { noticeAudit: { pending: string } }).noticeAudit.pending = '9.9.9'
      for (const window of BrowserWindow.getAllWindows()) window.webContents.send('mt::updates::state', update)
    }, found)
    const dismissals = () => app.evaluate(() =>
      (globalThis as unknown as { noticeAudit: { dismissed: number } }).noticeAudit.dismissed)
    const notice = page.locator('.mt-notification')

    await expect(notice).toHaveCount(0)
    await announce()
    await expect(notice).toHaveCount(1)
    await expect(notice).toContainText('Atualização disponível')
    await expect(notice).toContainText('O Markdown Core 9.9.9 está disponível.')
    await expect(notice).toHaveAttribute('role', 'alert')
    await capture(page, 'aviso-escuro.png')
    await notice.getByRole('button', { name: 'Dispensar' }).press('Enter')
    await expect(notice).toHaveCount(0)
    await expect.poll(dismissals).toBe(1)

    await page.evaluate(() => window.electron.ipcRenderer.send('mt::set-user-preference', { theme: 'light' }))
    // A find made while the welcome guide is open waits for it, covering none of its buttons.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('mt::show-welcome'))
    const guide = page.locator('.welcome-dialog')
    await expect(guide).toBeVisible()
    await announce()
    await expect(guide.locator('.welcome-footer')).toBeVisible()
    await expect(notice).toHaveCount(0)
    await capture(page, 'aviso-guia-aberto.png')
    await page.keyboard.press('Escape')
    await expect(guide).toHaveCount(0)
    await expect(notice).toBeVisible()
    expect(await dismissals()).toBe(1)
    // Reopening the guide over a visible notice hides it until the guide is closed.
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('mt::show-welcome'))
    await expect(guide).toBeVisible()
    await expect(notice).toBeHidden()
    await guide.locator('[data-action="welcome-skip"]').click()
    await expect(guide).toHaveCount(0)
    await expect(notice).toBeVisible()
    await capture(page, 'aviso-claro.png')
    const opened = app.waitForEvent('window')
    await notice.getByRole('button', { name: 'Ver detalhes' }).press('Enter')
    const settings = await opened
    await expect(settings.getByRole('heading', { name: 'Atualizações' })).toBeVisible()
    await expect(notice).toHaveCount(0)
    await expect.poll(dismissals).toBe(2)

    const status = settings.locator('.update-status')
    const results: [Partial<UpdateSnapshot>, string, string][] = [
      [{}, 'available', 'Uma versão com manifesto verificado está disponível.'],
      [{ phase: 'current', availableVersion: null, notes: '', manifestVerified: false }, 'current', 'Você já está usando a versão mais recente.'],
      [{ phase: 'error', error: 'network', availableVersion: null, notes: '', manifestVerified: false }, 'error', 'Não foi possível acessar o GitHub']
    ]
    for (const [patch, outcome, text] of results) {
      await app.evaluate(({ BrowserWindow }, update) => {
        for (const window of BrowserWindow.getAllWindows()) window.webContents.send('mt::updates::state', update)
      }, { ...found, ...patch })
      await expect(status).toHaveClass(new RegExp('is-' + outcome))
      await expect(status).toContainText(text)
      await expect(settings.getByRole('button', { name: /^(Baixar|Tentar baixar)/ })).toHaveCount(outcome === 'available' ? 1 : 0)
      await capture(settings, `resultado-${outcome}.png`)
    }
  } finally {
    await app.close()
  }
})
