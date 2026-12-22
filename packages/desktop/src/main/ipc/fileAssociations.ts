import { app, shell } from 'electron'
import log from 'electron-log'
import { isFileAssociationExtension } from 'common/filesystem/fileFormats'
import { handleRendererMessage } from './trusted'
import {
  applyFileAssociations,
  queryFileAssociations,
  type FileAssociationEnvironment
} from '../fileAssociations/windowsRegistry'

const WINDOWS_DEFAULT_APPS_URI = 'ms-settings:defaultapps'

const currentEnvironment = (): FileAssociationEnvironment => ({
  platform: process.platform,
  isPackaged: app.isPackaged,
  executablePath: process.execPath,
  resourcesPath: process.resourcesPath
})

export const registerFileAssociationHandlers = (
  hasExplicitPreference: () => boolean = () => false
): void => {
  handleRendererMessage('mt::file-associations::get-status', async() => {
    const snapshot = await queryFileAssociations(currentEnvironment())
    return { ...snapshot, hasExplicitPreference: hasExplicitPreference() }
  })

  handleRendererMessage('mt::file-associations::register', async(_event, extensions: unknown) => {
    if (!Array.isArray(extensions) || !extensions.every(isFileAssociationExtension)) {
      const snapshot = await queryFileAssociations(currentEnvironment())
      return {
        ok: false,
        registered: [],
        unregistered: [],
        error: 'invalid-extensions',
        snapshot: { ...snapshot, hasExplicitPreference: hasExplicitPreference() }
      }
    }
    try {
      const result = await applyFileAssociations(extensions, currentEnvironment())
      return {
        ...result,
        snapshot: { ...result.snapshot, hasExplicitPreference: hasExplicitPreference() }
      }
    } catch (error) {
      log.error('Failed to update file associations:', error)
      const snapshot = await queryFileAssociations(currentEnvironment())
      return {
        ok: false,
        registered: [],
        unregistered: [],
        error: 'registration-failed',
        snapshot: { ...snapshot, hasExplicitPreference: hasExplicitPreference() }
      }
    }
  })

  handleRendererMessage('mt::file-associations::open-system-settings', async() => {
    if (process.platform !== 'win32') return false
    try {
      await shell.openExternal(WINDOWS_DEFAULT_APPS_URI)
      return true
    } catch (error) {
      log.error('Failed to open Windows Default Apps settings:', error)
      return false
    }
  })
}
