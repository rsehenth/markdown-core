import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { BrowserWindow, ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'

export const getRendererEntry = (): URL =>
  import.meta.env.DEV && process.env.ELECTRON_RENDERER_URL
    ? new URL(process.env.ELECTRON_RENDERER_URL)
    : pathToFileURL(path.join(__dirname, '../renderer/index.html'))

export const matchesRendererEntry = (url: string, origin: string, entry: URL): boolean => {
  const frame = URL.parse(url)
  if (!frame || frame.username || frame.password || frame.pathname !== entry.pathname) return false
  if (entry.protocol === 'file:') {
    return frame.protocol === 'file:' && frame.host === entry.host && origin === 'file://'
  }
  return frame.origin === entry.origin && origin === entry.origin
}

const isTrustedSender = ({ sender, senderFrame }: IpcMainEvent | IpcMainInvokeEvent): boolean =>
  !!senderFrame &&
  senderFrame === sender.mainFrame &&
  !!BrowserWindow.fromWebContents(sender) &&
  matchesRendererEntry(senderFrame.url, senderFrame.origin, getRendererEntry())

export function onRendererMessage<T extends unknown[]>(
  channel: string,
  listener: (event: IpcMainEvent, ...args: T) => unknown
): void {
  ipcMain.on(channel, (event, ...args: T) => {
    if (!isTrustedSender(event)) {
      // A synchronous caller still needs a reply so it can finish initialization.
      event.returnValue = undefined
      return
    }
    try {
      void Promise.resolve(listener(event, ...args)).catch(() => {
        console.error(`Renderer message failed (${channel})`)
      })
    } catch {
      console.error(`Renderer message failed (${channel})`)
    }
  })
}

export function handleRendererMessage<T extends unknown[]>(
  channel: string,
  listener: (event: IpcMainInvokeEvent, ...args: T) => unknown
): void {
  ipcMain.handle(channel, (event, ...args: T) => {
    if (!isTrustedSender(event)) throw new Error('Untrusted IPC sender')
    return listener(event, ...args)
  })
}
