import { ref, watch } from 'vue'
import { defineStore } from 'pinia'
import type { ReadingAnchor, SourceSelection } from '@shared/types/files'
import { t } from '@/i18n'
import { useEditorStore } from './editor'
import { useLogAnalysisStore } from './logAnalysis'
import { NavigationHistory, type NavigationEntry } from '@/services/navigationHistory'
import {
  addBookmark,
  bookmarkDocumentKey,
  listBookmarks,
  relocateBookmarks,
  removeBookmark as removeBookmarkRecord,
  renameBookmark as renameBookmarkRecord,
  type Bookmark
} from '@/services/bookmarks'
import {
  applyNavigationTarget,
  captureActivePosition,
  getSourceEditorInfo,
  goToSourceLine,
  setPendingNavigation
} from '@/services/viewNavigation'

const history = new NavigationHistory()
const backDepth = ref(0)
const forwardDepth = ref(0)
const bookmarkVersion = ref(0)

const updateDepths = (): void => {
  backDepth.value = history.backDepth
  forwardDepth.value = history.forwardDepth
}

export const useNavigationStore = defineStore('navigation', () => {
  const editorStore = useEditorStore()

  const captureEntry = (kind: string): NavigationEntry | null => {
    const file = editorStore.currentFile
    if (!file) return null
    const position = captureActivePosition()
    if (!position) return null
    return { tabId: file.id, anchor: position.anchor, kind, at: Date.now() }
  }

  const applyEntry = (entry: NavigationEntry): boolean => {
    const tab = editorStore.tabs.find((item) => item.id === entry.tabId)
    if (!tab) return false
    // A jump has to be visible: it lands in the editor, not behind the analysis view.
    useLogAnalysisStore().close(tab.id)
    const target = { kind: 'anchor' as const, anchor: entry.anchor }
    if (editorStore.currentFile?.id === tab.id) {
      return applyNavigationTarget(target, tab.id)
    }
    setPendingNavigation(tab.id, target)
    editorStore.UPDATE_CURRENT_FILE(tab)
    return true
  }

  /** Remember the current viewport before a deliberate navigation. */
  const recordCurrent = (kind: string): void => {
    const entry = captureEntry(kind)
    if (!entry) return
    history.record(entry)
    updateDepths()
  }

  const goBack = (): boolean => {
    const entry = captureEntry('history')
    const target = history.back(entry)
    updateDepths()
    return target ? applyEntry(target) : false
  }

  const goForward = (): boolean => {
    const entry = captureEntry('history')
    const target = history.forward(entry)
    updateDepths()
    return target ? applyEntry(target) : false
  }

  const currentKey = (): string => bookmarkDocumentKey(editorStore.currentFile)

  const currentBookmarks = (): Bookmark[] => {
    // Reading the revision makes callers track bookmark changes.
    void bookmarkVersion.value
    const key = currentKey()
    return key ? listBookmarks(key) : []
  }

  const defaultBookmarkName = (index: number): string => {
    const position = captureActivePosition()
    const file = editorStore.currentFile
    if (position?.headingText) return position.headingText
    if (position?.blockText) return position.blockText
    if (position?.sourceLine !== undefined && file) {
      const fallback = t('navigation.bookmarkLine', { line: position.sourceLine + 1 })
      if (fallback !== 'navigation.bookmarkLine') return fallback
    }
    const fallback = t('navigation.bookmarkDefault', { index })
    return fallback === 'navigation.bookmarkDefault' ? `Bookmark ${index}` : fallback
  }

  /** Add a bookmark at the current viewport position; returns null without a position. */
  const addBookmarkHere = (name?: string): Bookmark | null => {
    const key = currentKey()
    // The analysis view has no reading anchor; the hidden editor's would be misleading.
    if (!key || useLogAnalysisStore().isActive) return null
    const position = captureActivePosition()
    if (!position) return null
    const count = listBookmarks(key).length
    const label = name?.trim() || defaultBookmarkName(count + 1)
    const bookmark = addBookmark(key, { name: label, anchor: position.anchor })
    if (!bookmark) return null
    bookmarkVersion.value += 1
    return bookmark
  }

  const renameBookmark = (id: string, name: string): boolean => {
    const key = currentKey()
    if (!key) return false
    const changed = renameBookmarkRecord(key, id, name)
    if (changed) bookmarkVersion.value += 1
    return changed
  }

  const removeBookmark = (id: string): boolean => {
    const key = currentKey()
    if (!key) return false
    const removed = removeBookmarkRecord(key, id)
    if (removed) bookmarkVersion.value += 1
    return removed
  }

  const jumpToBookmark = (bookmark: Bookmark): boolean => {
    const file = editorStore.currentFile
    if (!file) return false
    useLogAnalysisStore().close(file.id)
    recordCurrent('bookmark')
    return applyNavigationTarget(
      { kind: 'anchor', anchor: bookmark.anchor as ReadingAnchor },
      file.id
    )
  }

  const goToLine = (lineNumber: number): number | null => {
    const file = editorStore.currentFile
    if (!file || !getSourceEditorInfo()) return null
    recordCurrent('line')
    return goToSourceLine(lineNumber, file.id)
  }

  /** Jump to a search match range, switching tabs without changing any document. */
  const navigateToSearchResult = (tabId: string, range: SourceSelection): boolean => {
    const tab = editorStore.tabs.find((item) => item.id === tabId)
    if (!tab) return false
    useLogAnalysisStore().close(tabId)
    recordCurrent('search')
    const target = { kind: 'range' as const, range }
    if (editorStore.currentFile?.id === tabId) {
      return applyNavigationTarget(target, tabId)
    }
    setPendingNavigation(tabId, target)
    editorStore.UPDATE_CURRENT_FILE(tab)
    return true
  }

  watch(
    () => editorStore.tabs.map((tab) => tab.id).join('|'),
    () => {
      history.prune(new Set(editorStore.tabs.map((tab) => tab.id)))
      updateDepths()
    }
  )

  // Keep bookmarks attached when a tab is renamed or saved under a new path.
  let keys = new Map(editorStore.tabs.map((tab) => [tab.id, bookmarkDocumentKey(tab)]))
  watch(
    () => editorStore.tabs.map((tab) => `${tab.id}\t${tab.pathname}`).join('\n'),
    () => {
      const next = new Map(editorStore.tabs.map((tab) => [tab.id, bookmarkDocumentKey(tab)]))
      let moved = false
      for (const [id, oldKey] of keys) {
        const newKey = next.get(id)
        if (newKey && oldKey && newKey !== oldKey) {
          relocateBookmarks(oldKey, newKey)
          moved = true
        }
      }
      keys = next
      if (moved) bookmarkVersion.value += 1
    }
  )

  return {
    backDepth,
    forwardDepth,
    bookmarkVersion,
    recordCurrent,
    goBack,
    goForward,
    currentBookmarks,
    addBookmarkHere,
    renameBookmark,
    removeBookmark,
    jumpToBookmark,
    goToLine,
    navigateToSearchResult
  }
})
