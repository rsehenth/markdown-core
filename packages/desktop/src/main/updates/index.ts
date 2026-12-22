import { randomUUID } from 'node:crypto'
import { lstat, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { app, BrowserWindow, dialog, shell } from 'electron'
import type Accessor from '../app/accessor'
import type { UpdateSnapshot } from '@shared/types/updates'
import { verifyArtifact, type UpdateArch } from '../../common/updates/manifest'
import { t } from '../i18n'
import { handleRendererMessage, onRendererMessage } from '../ipc/trusted'
import { emitInternalChannel, onInternalChannel } from '../utils/internalIpc'
import { supportsUpdates, trust, updateKind } from './config'
import { GitHubUpdates, UpdateFailure, type Offer } from './github'
import { downloadArtifact, pruneDownloads, readLastChecked, removeDownload } from './storage'

const day = 24 * 60 * 60_000
const startupDelay = 60_000
const minimumCheckInterval = 60_000
const rateLimitDelay = 60 * 60_000

export function registerUpdates(accessor: Accessor): void {
  const installedVersion = app.getVersion()
  const kind = updateKind()
  const isEnabled = kind !== null && supportsUpdates(kind, installedVersion)
  const cache = path.join(accessor.paths.userDataPath, 'update-downloads')
  const history = path.join(accessor.paths.userDataPath, 'update-last-checked')
  const client = new GitHubUpdates()
  let state: UpdateSnapshot = {
    installedVersion, kind, phase: isEnabled ? 'idle' : 'disabled', lastChecked: null,
    availableVersion: null, notes: '', manifestVerified: false, integrityVerified: false,
    authenticodeVerified: false, percent: 0, error: null
  }
  const publish = (patch: Partial<UpdateSnapshot>): void => {
    state = { ...state, ...patch }
    if (!app.isReady()) return
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) window.webContents.send('mt::updates::state', state)
    }
  }
  const failed = (error: unknown, fallback: UpdateSnapshot['error']): void =>
    publish({ phase: 'error', error: error instanceof UpdateFailure ? error.code : fallback })

  const initialHistory = isEnabled
    ? readLastChecked(history).then((lastChecked) => { if (!state.lastChecked) publish({ lastChecked }) })
    : Promise.resolve()
  const allowAutomatic = () => accessor.preferences.getItem<boolean>('automaticUpdateChecks') === true

  let offer: Offer | null = null
  let staged: string | null = null
  let checkCancel: AbortController | null = null
  let automatic = false
  let downloadCancel: AbortController | null = null
  let busy = false
  let nextCheck = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  async function check(isAutomatic = false): Promise<void> {
    if (!isEnabled || busy || staged || Date.now() < nextCheck) return
    if (isAutomatic && (!allowAutomatic() || Date.now() - (state.lastChecked ?? 0) < day)) return
    busy = true
    automatic = isAutomatic
    const cancel = new AbortController()
    checkCancel = cancel
    nextCheck = Date.now() + minimumCheckInterval
    const lastChecked = Date.now()
    offer = null
    publish({
      phase: 'checking', lastChecked, error: null, availableVersion: null, notes: '',
      manifestVerified: false, integrityVerified: false, authenticodeVerified: false, percent: 0
    })
    const temporary = history + '.' + randomUUID()
    void writeFile(temporary, String(lastChecked), { flag: 'wx', mode: 0o600 })
      .then(() => rename(temporary, history)).catch(() => unlink(temporary).catch(() => {}))
    try {
      const result = await client.check(installedVersion, process.arch as UpdateArch, kind, trust.manifestSpki, cancel.signal)
      if (cancel.signal.aborted) return
      if (typeof result === 'string') publish({ phase: result })
      else {
        offer = result
        publish({ phase: 'available', availableVersion: result.version, notes: result.notes, manifestVerified: true })
      }
    } catch (error) {
      if (cancel.signal.aborted) return
      if (error instanceof UpdateFailure && error.code === 'rate-limit') nextCheck = Date.now() + rateLimitDelay
      failed(error, 'network')
    } finally {
      checkCancel = null
      busy = false
      if (cancel.signal.aborted) publish({ phase: 'idle' })
    }
  }

  function schedule(): void {
    clearTimeout(timer)
    if (!isEnabled || !allowAutomatic()) {
      if (automatic) checkCancel?.abort()
      return
    }
    const delay = Math.max(startupDelay, (state.lastChecked ?? 0) + day - Date.now())
    timer = setTimeout(() => { void check(true).finally(schedule) }, delay)
    timer.unref()
  }

  async function download(): Promise<void> {
    if (!offer || busy || staged) return
    const selected = offer
    const cancel = new AbortController()
    downloadCancel = cancel
    busy = true
    publish({ phase: 'downloading', percent: 0, error: null })
    let file: string | undefined
    try {
      await lstat(cache).then((info) => info.isDirectory() ? pruneDownloads(cache) : undefined).catch(() => {})
      file = await downloadArtifact(client, cache, selected, cancel.signal,
        (percent) => publish({ percent }), () => publish({ phase: 'verifying' }))
      if (selected.artifact.kind !== 'zip') {
        const { verifyWindowsSigner } = await import('./windows')
        await verifyWindowsSigner(file, trust.windowsSignerSha256)
      }
      cancel.signal.throwIfAborted()
      staged = file
      publish({ phase: 'ready', integrityVerified: true, authenticodeVerified: selected.artifact.kind !== 'zip' })
    } catch (error) {
      if (file) await removeDownload(file)
      if (cancel.signal.aborted) publish({ phase: 'canceled', percent: 0 })
      else failed(error, 'storage')
    } finally {
      downloadCancel = null
      busy = false
    }
  }

  async function useDownload(window: BrowserWindow): Promise<void> {
    if (!offer || !staged || busy || state.phase !== 'ready') return
    const selected = offer.artifact
    const file = staged
    busy = true
    const notifyFailure = () => dialog.showErrorBox(t('preferences.updates.title'), t('preferences.updates.errors.install'))
    const reverify = async() => {
      try {
        await verifyArtifact(file, selected)
      } catch {
        throw new UpdateFailure('integrity')
      }
      if (selected.kind !== 'zip') {
        const { verifyWindowsSigner } = await import('./windows')
        await verifyWindowsSigner(file, trust.windowsSignerSha256)
      }
    }
    try {
      if (selected.kind !== 'nsis') {
        publish({ phase: 'verifying' })
        await reverify()
        shell.showItemInFolder(file)
        publish({ phase: 'ready' })
        return
      }

      const { response } = await dialog.showMessageBox(window, {
        type: 'question', title: t('preferences.updates.title'),
        message: t('preferences.updates.confirmInstall'), detail: t('preferences.updates.confirmDetail'),
        buttons: [t('preferences.updates.cancel'), t('preferences.updates.install')],
        defaultId: 0, cancelId: 0, noLink: true
      })
      if (response !== 1) return
      publish({ phase: 'installing' })
      const { prepareNsisLaunch } = await import('./windows')
      const launch = await prepareNsisLaunch(file, notifyFailure)
      const closed = await accessor.sessionHost.quitForUpdate(async() => {
        try {
          await reverify()
          return () => {
            try {
              launch()
            } catch {
              notifyFailure()
            }
          }
        } catch {
          notifyFailure()
          return null
        }
      })
      if (!closed) publish({ phase: 'ready' })
    } catch (error) {
      if (error instanceof UpdateFailure && (error.code === 'integrity' || error.code === 'authenticode')) {
        staged = null
        await removeDownload(file)
        publish({ integrityVerified: false, authenticodeVerified: false })
      }
      if (staged) publish({ phase: 'ready', error: 'install' })
      else failed(error, 'install')
    } finally {
      busy = false
    }
  }

  handleRendererMessage('mt::updates::get', async() => { await initialHistory; return state })
  handleRendererMessage('mt::updates::check', () => check())
  handleRendererMessage('mt::updates::download', () => download())
  handleRendererMessage('mt::updates::cancel', () => { downloadCancel?.abort() })
  handleRendererMessage('mt::updates::use-download', ({ sender }) => {
    const window = BrowserWindow.fromWebContents(sender)
    if (window) return useDownload(window)
  })
  onRendererMessage('mt::check-for-update', () => {
    emitInternalChannel('app-create-settings-window', 'updates')
    void check()
  })
  onInternalChannel('updates-from-menu', () => { void check() })
  onInternalChannel('broadcast-preferences-changed', (patch: Record<string, unknown>) => {
    if (Object.hasOwn(patch, 'automaticUpdateChecks')) schedule()
  })
  void app.whenReady().then(() => initialHistory).then(schedule)
  app.on('will-quit', () => {
    clearTimeout(timer)
    checkCancel?.abort()
    downloadCancel?.abort()
  })
}
