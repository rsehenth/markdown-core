import { setDocumentRootsSource } from './ipc/localAccess'
import './globalSetting'
import path from 'path'
import { app, dialog } from 'electron'
import log from 'electron-log'
import { electronApp, optimizer } from '@electron-toolkit/utils'

import cli from './cli'
import setupExceptionHandler, { initExceptionLogger } from './exceptionHandler'
import setupEnvironment from './app/env'
import type { AppEnvironment } from './app/env'
import { getLogLevel } from './utils'
import Accessor from './app/accessor'
import App from './app'
import { t } from './i18n'
import { APP_ID } from './config'
import { registerSandboxIpcHandlers } from './ipc'
import { setPlantumlServerSource } from './ipc/diagram'
import { registerUpdates } from './updates'

process.env.MARKDOWN_CORE_VERSION = MARKDOWN_CORE_VERSION
process.env.MARKDOWN_CORE_VERSION_STRING = MARKDOWN_CORE_VERSION_STRING

const args = cli()
const appEnvironment = setupEnvironment(args as Record<string, unknown>)
setupExceptionHandler()

const initializeLogger = (env: AppEnvironment): void => {
  // Renderer logging stays in the console. Avoid another session-wide preload
  // that forwards arbitrary renderer data into the persistent log.
  log.initialize({ preload: false })
  log.transports.console.level = import.meta.env.DEV ? 'info' : 'error'
  log.transports.file.resolvePathFn = (variables) => {
    // electron-log's PathVariables type doesn't model the browserWindow field
    // that's available at runtime for renderer-process logs. Cast through
    // unknown to access it without weakening the rest of the variables type.
    const vars = variables as unknown as { browserWindow?: { id?: number } }
    if (vars.browserWindow && vars.browserWindow.id) {
      return path.join(env.paths.logPath, `renderer-${vars.browserWindow.id}.log`)
    }
    return path.join(env.paths.logPath, 'main.log')
  }
  log.transports.file.level = getLogLevel()
  log.transports.file.sync = true
  log.errorHandler.startCatching({
    onError(error: unknown) {
      log.error('Uncaught Exception:', (error as Error)?.stack)
    }
  })
  initExceptionLogger()
}

initializeLogger(appEnvironment)

process.on('uncaughtException', (err: Error) => {
  log.error('Main uncaughtException:', err.stack)
})
process.on('unhandledRejection', (reason) => {
  log.error('Unhandled main-process rejection', reason instanceof Error ? reason.name : typeof reason)
})

if (args['--disable-gpu']) {
  app.disableHardwareAcceleration()
}

if (!process.mas && !import.meta.env.DEV) {
  // The running instance reads the files to open from this copy of the command
  // line; see its `second-instance` handler.
  const gotLock = app.requestSingleInstanceLock({ argv: process.argv })
  if (!gotLock) {
    process.stdout.write(t('error.otherInstanceDetected'))
    process.exit(0)
  }
}

registerSandboxIpcHandlers({
  exportThemeDirectory: path.join(appEnvironment.paths.userDataPath, 'themes', 'export'),
  moveInProject: (sender, request) => {
    const editor = accessor.windowManager.getEditorForWebContents(sender)
    if (!accessor.sessionHost || !editor?.sessionStateId) {
      throw new Error('Project session unavailable')
    }
    return accessor.sessionHost.moveSidebarItem(editor.sessionStateId, request)
  },
  move: (sender, src, dest, write) => {
    const editor = accessor.windowManager.getEditorForWebContents(sender)
    const host = accessor.sessionHost
    if (host && editor?.sessionStateId)
      return host.moveResource(editor.sessionStateId, src, dest, write)
    return write()
  }
}, () => accessor.preferences.getItem<boolean>('remoteImagesEnabled') === true, async() => ({
  currentUploader: String(await accessor.dataCenter.getItem('currentUploader') ?? ''),
  cliScript: String(await accessor.dataCenter.getItem('cliScript') ?? '')
}), () => accessor.preferences.hasExplicitItem('fileAssociations'))

electronApp.setAppUserModelId(APP_ID)

app.on('browser-window-created', (_, window) => {
  optimizer.watchWindowShortcuts(window)
})

let accessor: Accessor
try {
  accessor = new Accessor(appEnvironment)
} catch (err) {
  const errorObj = err instanceof Error ? err : new Error(String(err))
  const msgHint = errorObj.message.includes('Config schema violation')
    ? t('error.configSchemaViolation')
    : ''
  log.error(t('error.initializationFailed', { hint: msgHint }), errorObj)

  const EXIT_ON_ERROR = !!process.env.MARKTEXT_EXIT_ON_ERROR
  const SHOW_ERROR_DIALOG = !process.env.MARKTEXT_ERROR_INTERACTION
  if (!EXIT_ON_ERROR && SHOW_ERROR_DIALOG) {
    dialog.showErrorBox(
      t('error.startupError'),
      `${msgHint}${errorObj.message}\n\n${errorObj.stack ?? ''}`
    )
  }
  process.exit(1)
}
// Preferences only exist now; the fetch handler refuses everything until it
// knows which server the user configured.
setPlantumlServerSource(() =>
  accessor.preferences.getItem<boolean>('plantumlOnlineEnabled')
    ? accessor.preferences.getItem<string>('plantumlServer') ?? ''
    : ''
)
setDocumentRootsSource(
  (sender) => accessor.windowManager.getEditorForWebContents(sender)?.documentResourceRoots ?? [],
  () => accessor.dataCenter.imageFolderPath
)

const appController = new App(accessor, args as unknown as { _: string[] })
appController.init()
registerUpdates(accessor)

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
