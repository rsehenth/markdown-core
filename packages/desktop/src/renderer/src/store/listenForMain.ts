import { defineStore } from 'pinia'
import bus from '../bus'
import { useEditorStore } from './editor'
import { useLayoutStore } from './layout'
import { useLogAnalysisStore } from './logAnalysis'

export const useListenForMainStore = defineStore('listenForMain', () => {
  let stopEditListener: (() => void) | undefined
  function EDITOR_EDIT_ACTION(type: string): void {
    if (
      useEditorStore().currentFile?.readOnly &&
      ![
        'copy', 'copyAll', 'copyAsRich', 'copyAsHtml', 'selectAll', 'find', 'findNext', 'findPrev', 'findInFolder', 'findInOpenDocuments', 'goToLine', 'addBookmark'
      ].includes(type)
    )
      return
    if (useLogAnalysisStore().isActive) {
      // These act on the analysis view, never on the editor underneath it.
      if (['find', 'findNext', 'findPrev'].includes(type)) {
        bus.emit('log-analysis-action', type)
        return
      }
      if (!['copyAll', 'selectAll', 'findInFolder', 'findInOpenDocuments', 'goToLine'].includes(type))
        return
    }
    const layoutStore = useLayoutStore()
    if (type === 'findInFolder') {
      layoutStore.SET_SEARCH_SCOPE('folder')
      layoutStore.SET_LAYOUT({
        rightColumn: 'search',
        showSideBar: true
      })
    }
    if (type === 'findInOpenDocuments') {
      layoutStore.SET_SEARCH_SCOPE('openDocuments')
      layoutStore.SET_LAYOUT({
        rightColumn: 'search',
        showSideBar: true
      })
    }
    bus.emit(type, type)
  }

  function LISTEN_FOR_EDIT(): () => void {
    // App remounts during HMR must not multiply commands from one IPC event.
    stopEditListener?.()
    const stopIpc = window.electron.ipcRenderer.on('mt::editor-edit-action', (_e, type) => {
      EDITOR_EDIT_ACTION(type as string)
    })
    const onEditAction = (type: unknown) => EDITOR_EDIT_ACTION(type as string)
    bus.on('mt::editor-edit-action', onEditAction)
    const stop = () => {
      stopIpc()
      bus.off('mt::editor-edit-action', onEditAction)
      if (stopEditListener === stop) stopEditListener = undefined
    }
    stopEditListener = stop
    return stop
  }

  function LISTEN_FOR_SHOW_DIALOG(): void {
    window.electron.ipcRenderer.on('mt::show-welcome', () => {
      bus.emit('showWelcome')
    })
    window.electron.ipcRenderer.on('mt::about-dialog', () => {
      bus.emit('aboutDialog')
    })
    window.electron.ipcRenderer.on('mt::show-export-dialog', (_e, type) => {
      bus.emit('showExportDialog', type)
    })
  }

  /** Main asked for the document to convert; reply from the editor store. */
  function LISTEN_FOR_PANDOC_EXPORT(): void {
    window.electron.ipcRenderer.on('mt::export-with-pandoc', (_e, target) => {
      useEditorStore().EXPORT_PANDOC(target as string)
    })
  }

  function LISTEN_FOR_PARAGRAPH_INLINE_STYLE(): void {
    window.electron.ipcRenderer.on('mt::editor-paragraph-action', (_e, { type }) => {
      if (!useLogAnalysisStore().isActive) bus.emit('paragraph', type)
    })
    window.electron.ipcRenderer.on('mt::editor-format-action', (_e, { type }) => {
      if (!useLogAnalysisStore().isActive) bus.emit('format', type)
    })
  }

  return {
    EDITOR_EDIT_ACTION,
    LISTEN_FOR_EDIT,
    LISTEN_FOR_SHOW_DIALOG,
    LISTEN_FOR_PANDOC_EXPORT,
    LISTEN_FOR_PARAGRAPH_INLINE_STYLE
  }
})
