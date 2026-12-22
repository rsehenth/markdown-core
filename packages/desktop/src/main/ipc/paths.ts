import { handleRendererMessage, onRendererMessage } from './trusted'
import { isSamePathSync, isImageFile } from 'common/filesystem/paths'

export const registerPathHandlers = (): void => {
  // Only filesystem-backed predicates need IPC; pure path checks stay in preload.
  onRendererMessage('mt::paths::is-same-sync', (event, a: string, b: string) => {
    event.returnValue = isSamePathSync(a, b, true)
  })
  handleRendererMessage('mt::paths::is-image', (_e, p: string) => isImageFile(p))
}
