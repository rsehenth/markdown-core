import { watch, type Ref } from 'vue'
import notice from './notification'
import { t } from '../i18n'

// Main hands a version found in the background to one window, once; the others get null.
export const listenForUpdateNotice = (guideOpen: Ref<boolean>): (() => void) => {
  const ipc = window.electron.ipcRenderer

  const claim = async(): Promise<void> => {
    // A minimized window leaves the notice for one the user can see, and the welcome guide
    // goes first: the Escape that closes it would also close a notice waiting behind it.
    if (document.visibilityState !== 'visible' || guideOpen.value) return
    const version = await ipc.invoke('mt::updates::claim-notice')
    if (!version) return
    await notice.notify({
      title: t('preferences.updates.noticeTitle'),
      message: t('preferences.updates.noticeMessage', { version }),
      type: 'info',
      time: 0,
      className: 'mt-update-notice',
      actions: [
        { label: t('preferences.updates.noticeDetails'), onClick: () => void ipc.invoke('mt::updates::show') },
        // The close icon is not focusable, so keyboard users dismiss from here.
        { label: t('preferences.updates.noticeDismiss'), onClick: () => {} }
      ]
    })
    // Reached only when the notice is closed, not when the app quits with it open.
    await ipc.invoke('mt::updates::dismiss-notice')
  }

  const retry = (): void => void claim()
  const off = ipc.on('mt::updates::state', (_event, snapshot) => {
    if (snapshot.phase === 'available') retry()
  })
  document.addEventListener('visibilitychange', retry)
  const unwatch = watch(guideOpen, retry)
  retry()
  return () => {
    off()
    unwatch()
    document.removeEventListener('visibilitychange', retry)
  }
}
