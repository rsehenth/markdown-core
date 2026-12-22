import { handleRendererMessage } from './trusted'
import { BrowserWindow, dialog } from 'electron'
import log from 'electron-log'
import type { SaveDialogRequest } from '@shared/types/ipc'
import { allowImageSave } from './localAccess'

export const registerDialogHandlers = (): void => {
  handleRendererMessage('mt::dialog::show-save', async(event, request: SaveDialogRequest) => {
    const win = BrowserWindow.fromWebContents(event.sender)
    if (!win || !request || typeof request !== 'object') return null
    const { title, defaultPath, filters } = request
    if (
      (title !== undefined && typeof title !== 'string') ||
      (defaultPath !== undefined && typeof defaultPath !== 'string') ||
      !Array.isArray(filters) || filters.length !== 1 ||
      typeof filters[0]?.name !== 'string' || !Array.isArray(filters[0].extensions) ||
      filters[0].extensions.length !== 1 || !['png', 'svg'].includes(filters[0].extensions[0])
    ) return null
    try {
      const result = await dialog.showSaveDialog(win, { title, defaultPath, filters })
      if (result.canceled || !result.filePath ||
          !result.filePath.toLowerCase().endsWith(`.${filters[0].extensions[0]}`)) return null
      return await allowImageSave(event.sender, result.filePath) ? result.filePath : null
    } catch {
      log.error('Image save dialog failed')
      return null
    }
  })
}
