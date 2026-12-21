import path from 'path'
import { autoUpdater } from 'electron-updater'
import { BrowserWindow, Menu, ipcMain } from 'electron'
import { isFile } from 'common/filesystem'
import { COMMANDS } from '../../commands'
import type { CommandManager } from '../../commands'
import { isOsx } from '../../config'

let runningUpdate = false
let win: BrowserWindow | null = null

const hasUpdateConfiguration = (): boolean =>
  !!process.resourcesPath && isFile(path.join(process.resourcesPath, 'app-update.yml'))

const notifyUpdatesUnavailable = (browserWindow: BrowserWindow | null): void => {
  if (browserWindow) {
    browserWindow.webContents.send(
      'mt::UPDATE_NOT_AVAILABLE',
      'Update checks are not configured for Markdown Core.'
    )
  }
}

autoUpdater.autoDownload = false

autoUpdater.on('error', (error: Error) => {
  if (win) {
    // Preserve the JS behavior: it tolerated `null` here; the typed event
    // shape doesn't, but the same defensive code below stays in place.
    const err = error as Error | null
    win.webContents.send(
      'mt::UPDATE_ERROR',
      err === null ? 'Error: unknown' : (err.message || err).toString()
    )
  }
})

autoUpdater.on('update-available', (_info) => {
  if (win) {
    win.webContents.send(
      'mt::UPDATE_AVAILABLE',
      'Found an update, do you want download and install now?'
    )
  }
  runningUpdate = false
})

autoUpdater.on('update-not-available', (_info) => {
  if (win) {
    win.webContents.send('mt::UPDATE_NOT_AVAILABLE', 'Current version is up-to-date.')
  }
  runningUpdate = false
})

autoUpdater.on('update-downloaded', (_event) => {
  // TODO: We should ask the user, so that the user can save all documents and
  // not just force close the application.

  if (win) {
    win.webContents.send(
      'mt::UPDATE_DOWNLOADED',
      'Update downloaded, application will be quit for update...'
    )
  }
  setImmediate(() => autoUpdater.quitAndInstall())
})

ipcMain.on('mt::NEED_UPDATE', (_e, { needUpdate }: { needUpdate: boolean }) => {
  if (!hasUpdateConfiguration()) {
    runningUpdate = false
    return
  }
  if (needUpdate) {
    autoUpdater.downloadUpdate()
  } else {
    runningUpdate = false
  }
})

ipcMain.on('mt::check-for-update', (e) => {
  const senderWin = BrowserWindow.fromWebContents(e.sender)
  checkUpdates(senderWin)
})


export const userSetting = (): void => {
  ipcMain.emit('app-create-settings-window')
}

export const checkUpdates = (browserWindow: BrowserWindow | null): void => {
  if (!hasUpdateConfiguration()) {
    runningUpdate = false
    notifyUpdatesUnavailable(browserWindow)
    return
  }
  if (!runningUpdate) {
    runningUpdate = true
    win = browserWindow
    autoUpdater.checkForUpdates()
  }
}

export const osxHide = (): void => {
  if (isOsx) {
    Menu.sendActionToFirstResponder('hide:')
  }
}

export const osxHideAll = (): void => {
  if (isOsx) {
    Menu.sendActionToFirstResponder('hideOtherApplications:')
  }
}

export const osxShowAll = (): void => {
  if (isOsx) {
    Menu.sendActionToFirstResponder('unhideAllApplications:')
  }
}


export const loadMarktextCommands = (commandManager: CommandManager): void => {
  commandManager.add(COMMANDS.MT_HIDE, osxHide)
  commandManager.add(COMMANDS.MT_HIDE_OTHERS, osxHideAll)
}
