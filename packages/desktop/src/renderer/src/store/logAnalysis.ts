import { computed, ref } from 'vue'
import { defineStore } from 'pinia'
import bus from '@/bus'
import { useEditorStore } from './editor'

export interface LogViewState {
  levels: number[]
  query: string
  collapsed: boolean
  /** Original line index last read, so returning to a tab keeps the place. */
  line: number
}

/** The analysis view takes over Go to Line while it is open. */
export interface LogViewer {
  info: () => { lineCount: number; currentLine: number }
  goToLine: (line: number) => void
}

/** Log Analysis is per tab and per session: it is never on unless asked for. */
export const useLogAnalysisStore = defineStore('logAnalysis', () => {
  const tabs = ref<Record<string, LogViewState>>({})
  let viewer: LogViewer | null = null

  const state = computed(() => {
    const id = useEditorStore().currentFile?.id
    return id ? tabs.value[id] : undefined
  })
  const isActive = computed(() => !!state.value)

  /** Leaves the mode for a tab; used too when a jump has to show the editor. */
  const close = (id = useEditorStore().currentFile?.id): void => {
    if (!id || !tabs.value[id]) return
    delete tabs.value[id]
    bus.emit('editor-focus')
  }

  const toggle = (): void => {
    const editorStore = useEditorStore()
    const id = editorStore.currentFile?.id
    if (!id) return
    if (tabs.value[id]) return close()
    // Pending editor input has to reach the store before the view reads it.
    editorStore.flushActiveEditor()
    tabs.value[id] = { levels: [], query: '', collapsed: false, line: 0 }
  }

  const listen = (): void => {
    bus.on('toggle-log-analysis', toggle)
    window.electron.ipcRenderer.on('mt::toggle-log-analysis', toggle)
  }

  return {
    listen,
    tabs,
    state,
    isActive,
    toggle,
    close,
    registerViewer: (value: LogViewer | null): void => {
      viewer = value
    },
    getViewer: (): LogViewer | null => viewer
  }
})
