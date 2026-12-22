import { stat } from 'node:fs/promises'
import { safeExternalUrl } from './externalUrl'
import { allowSelectedImage, isLocalAbsolutePath, resolveDocumentResource, resolveImageOutput } from './localAccess'
import { handleRendererMessage, onRendererMessage } from './trusted'
import { shell, clipboard } from 'electron'
import log from 'electron-log'
import { fileURLToPath } from 'url'
import type { ClipboardImageWriteOptions } from '@shared/types/ipc'
import { writeClipboardImage } from './clipboardImage'

export const registerShellHandlers = (): void => {
  const openExternal = async(url: unknown): Promise<boolean> => {
    const target = safeExternalUrl(url)
    if (!target) return false
    try {
      await shell.openExternal(target)
      return true
    } catch {
      return false
    }
  }
  handleRendererMessage('mt::shell::open-external', (_event, url: string) => openExternal(url))
  onRendererMessage('mt::shell::open-external', (_event, url: string) => openExternal(url))
  onRendererMessage('mt::shell::show-item', async(event, fullPath: string) => {
    const target = await resolveDocumentResource(event.sender, fullPath)
    if (target) shell.showItemInFolder(target)
  })
  handleRendererMessage('mt::shell::open-path', async(event, fullPath: string) => {
    try {
      const target = await resolveImageOutput(event.sender, fullPath)
      if (!target || !(await stat(target)).isDirectory()) return 'Unsupported directory'
      return (await shell.openPath(target)) ? 'Unable to open directory' : ''
    } catch {
      return 'Unable to open directory'
    }
  })

  handleRendererMessage('mt::clipboard::write-text', async(_e, text: string) => {
    if (typeof text !== 'string') return false
    try {
      await clipboard.writeText(text)
      return true
    } catch {
      return false
    }
  })
  handleRendererMessage(
    'mt::clipboard::write-image',
    async(event, png: Uint8Array, options?: ClipboardImageWriteOptions) => {
      try {
        return await writeClipboardImage(event.sender.id, png, options)
      } catch (err) {
        log.error('clipboard.write failed:', err)
        return false
      }
    }
  )

  handleRendererMessage('mt::clipboard::read-text', async() => {
    try {
      return await clipboard.readText()
    } catch {
      return ''
    }
  })

  handleRendererMessage('mt::clipboard::guess-file-path', async(event) => {
    try {
      // Electron maps native file references to this MIME type on all platforms.
      const items = await clipboard.read()
      for (const item of items) {
        if (!item.types.includes('text/uri-list')) continue
        const blob = await item.getType('text/uri-list')
        const uri = (await blob.text()).split(/\r?\n/).find((line) => /^file:\/\//i.test(line))
        if (uri) {
          const pathname = fileURLToPath(uri)
          if (!isLocalAbsolutePath(pathname)) return ''
          await allowSelectedImage(event.sender, pathname)
          return pathname
        }
      }
      return ''
    } catch (err) {
      log.error('clipboard.guess-file-path failed:', err)
      return ''
    }
  })
}
