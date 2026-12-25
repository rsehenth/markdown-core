import { randomUUID } from 'node:crypto'
import { lstat, rename, unlink, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { app, BrowserWindow, dialog, shell } from 'electron'
import type Accessor from '../app/accessor'
import type { UpdateSnapshot } from '@shared/types/updates'
import { verifyArtifact } from '../../common/updates/manifest'
import { t } from '../i18n'
import { handleRendererMessage, onRendererMessage } from '../ipc/trusted'
import { emitInternalChannel, onInternalChannel } from '../utils/internalIpc'
import { supportsUpdates, trust, updateTarget } from './config'
import { GitHubUpdates, UpdateFailure, type Offer } from './github'
import { downloadArtifact, pruneDownloads, readDismissed, readLastChecked, removeDownload } from './storage'
import { launchNsisUpdate } from './windows'

const day = 24 * 60 * 60_000
const startupDelay = 60_000
const minimumCheckInterval = 60_000
const rateLimitDelay = 60 * 60_000

export function registerUpdates(accessor: Accessor): void {
  const installedVersion = app.getVersion()
  const target = updateTarget()
  const kind = target?.platform === 'darwin' ? null : target?.kind ?? null
  const isEnabled = supportsUpdates(target, installedVersion)
  const cache = path.join(accessor.paths.userDataPath, 'update-downloads')
  const history = path.join(accessor.paths.userDataPath, 'update-last-checked')
  const dismissal = path.join(accessor.paths.userDataPath, 'update-dismissed')
  const client = new GitHubUpdates()
  // A background find waiting for a window, and the version already announced or dismissed.
  let notice: string | null = null
  let announced: string | null = null
  const save = (file: string, value: string): void => {
    const temporary = file + '.' + randomUUID()
    void writeFile(temporary, value, { flag: 'wx', mode: 0o600 })
      .then(() => rename(temporary, file)).catch(() => unlink(temporary).catch(() => {}))
  }
  let state: UpdateSnapshot = {
    installedVersion, platform: target?.platform ?? process.platform, arch: target?.arch ?? process.arch,
    kind, phase: isEnabled ? 'idle' : 'disabled', lastChecked: null,
    availableVersion: null, notes: '', manifestVerified: false, integrityVerified: false,
    percent: 0, error: null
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
    ? Promise.all([readLastChecked(history), readDismissed(dismissal)]).then(([lastChecked, dismissed]) => {
      announced ??= dismissed
      if (!state.lastChecked) publish({ lastChecked })
    })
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
    if (!isEnabled || !target || busy || staged || Date.now() < nextCheck) return
    if (isAutomatic && (!allowAutomatic() || Date.now() - (state.lastChecked ?? 0) < day)) return
    busy = true
    automatic = isAutomatic
    const cancel = new AbortController()
    checkCancel = cancel
    nextCheck = Date.now() + minimumCheckInterval
    const lastChecked = Date.now()
    offer = null
    notice = null
    publish({
      phase: 'checking', kind, lastChecked, error: null, availableVersion: null, notes: '',
      manifestVerified: false, integrityVerified: false, percent: 0
    })
    save(history, String(lastChecked))
    try {
      const result = await client.check(installedVersion, target, trust.manifestSpki, cancel.signal)
      if (cancel.signal.aborted) return
      if (typeof result === 'string') publish({ phase: result })
      else {
        offer = result
        // A manual check shows its result in Preferences, so only a background one notifies.
        if (isAutomatic && result.version !== announced) notice = result.version
        publish({
          phase: 'available', kind: result.artifact.kind, availableVersion: result.version,
          notes: result.notes, manifestVerified: true
        })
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
    if (!offer || !state.manifestVerified || busy || staged) return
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
      cancel.signal.throwIfAborted()
      staged = file
      publish({ phase: 'ready', integrityVerified: true })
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
    if (!offer || !staged || busy || state.phase !== 'ready' ||
        !state.manifestVerified || !state.integrityVerified) return
    const selected = offer.artifact
    const file = staged
    const isSetup = selected.platform === 'win32' && selected.kind === 'nsis'
    const isAppImage = selected.platform === 'linux' && selected.kind === 'appimage'
    const handoffError = isSetup ? 'install' : 'handoff'
    busy = true
    const notifyFailure = (code: 'integrity' | 'install' | 'handoff') =>
      dialog.showErrorBox(t('preferences.updates.title'), t('preferences.updates.errors.' + code))
    const reverify = async(): Promise<boolean> => {
      try {
        if (!(await lstat(file)).isFile()) throw new Error('Invalid staged file')
        await verifyArtifact(file, selected)
        return true
      } catch {
        staged = null
        publish({ phase: 'error', error: 'integrity', integrityVerified: false })
        await removeDownload(file)
        return false
      }
    }
    try {
      if (!isSetup && !isAppImage) {
        publish({ phase: 'verifying' })
        if (!(await reverify())) return
        shell.showItemInFolder(file)
        publish({ phase: 'ready' })
        return
      }

      const { response } = await dialog.showMessageBox(window, {
        type: 'question', title: t('preferences.updates.title'),
        message: t(isSetup ? 'preferences.updates.confirmInstall' : 'preferences.updates.confirmAppImage'),
        detail: t(isSetup ? 'preferences.updates.confirmDetail' : 'preferences.updates.appImage'),
        buttons: [t('preferences.updates.cancel'), t(isSetup ? 'preferences.updates.install' : 'preferences.updates.closeAndShow')],
        defaultId: 0, cancelId: 0, noLink: true
      })
      if (response !== 1) return
      publish({ phase: 'installing' })
      const closed = await accessor.sessionHost.quitForUpdate(async() => {
        if (!(await reverify())) {
          notifyFailure('integrity')
          return null
        }
        return () => {
          try {
            if (isSetup) launchNsisUpdate(file, () => notifyFailure('install'))
            else shell.showItemInFolder(file)
          } catch {
            notifyFailure(handoffError)
          }
        }
      })
      if (!closed && staged) publish({ phase: 'ready' })
    } catch (error) {
      if (staged) publish({ phase: 'ready', error: handoffError })
      else failed(error, handoffError)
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
  handleRendererMessage('mt::updates::claim-notice', () => {
    const version = notice
    if (version) {
      announced = version
      notice = null
    }
    return version
  })
  handleRendererMessage('mt::updates::dismiss-notice', () => {
    if (announced) save(dismissal, announced)
  })
  handleRendererMessage('mt::updates::show', () => {
    emitInternalChannel('app-create-settings-window', 'updates')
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
