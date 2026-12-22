import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { session, webContents } from 'electron'
import { containsPath } from 'common/filesystem/paths'
import { getRendererEntry } from '../ipc/trusted'
import { isConfiguredPlantumlImage } from '../ipc/diagram'
import { resolveLocalImage } from '../ipc/localAccess'

const isRemoteImage = (url: URL): boolean =>
  url.protocol === 'https:' && !url.username && !url.password

export const configureRendererSession = (allowRemoteImages: () => boolean): void => {
  const rendererSession = session.defaultSession
  const entry = getRendererEntry()
  const bundledDirectory = entry.protocol === 'file:' ? path.dirname(fileURLToPath(entry)) : null

  rendererSession.setPermissionCheckHandler(() => false)
  rendererSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  rendererSession.setDevicePermissionHandler(() => false)

  rendererSession.webRequest.onBeforeRequest(async(details, callback) => {
    const url = URL.parse(details.url)
    let allow = false
    try {
      if (url?.protocol === 'file:' && !url.host) {
        const contents = details.webContents ??
          (details.webContentsId === undefined ? undefined : webContents.fromId(details.webContentsId))
        const bundled = bundledDirectory && containsPath(bundledDirectory, fileURLToPath(url))
        allow = !!bundled || (
          !!contents &&
          ['image', 'xhr'].includes(details.resourceType) &&
          !!await resolveLocalImage(contents, url)
        )
      } else if (url && ['http:', 'https:', 'ws:', 'wss:'].includes(url.protocol)) {
        const devAsset = import.meta.env.DEV && (
          url.origin === entry.origin ||
          (details.resourceType === 'webSocket' &&
            url.origin.replace(/^ws(s?):/, 'http$1:') === entry.origin)
        )
        allow = !!devAsset || (
          ['image', 'xhr', 'other'].includes(details.resourceType) &&
          details.method === 'GET' && isConfiguredPlantumlImage(url.href)
        ) || (
          (details.resourceType === 'image' || (!details.webContents && details.resourceType === 'xhr')) &&
          details.method === 'GET' &&
          allowRemoteImages() && isRemoteImage(url)
        )
      } else {
        allow = url?.protocol === 'data:' || url?.protocol === 'blob:' || url?.protocol === 'devtools:'
      }
    } catch {
      allow = false
    } finally {
      callback({ cancel: !allow })
    }
  })

  rendererSession.webRequest.onBeforeSendHeaders((details, callback) => {
    if (details.resourceType === 'image' || isConfiguredPlantumlImage(details.url)) {
      for (const key of Object.keys(details.requestHeaders)) {
        if (/^(cookie|authorization|referer)$/i.test(key)) delete details.requestHeaders[key]
      }
    }
    callback({ requestHeaders: details.requestHeaders })
  })
}
