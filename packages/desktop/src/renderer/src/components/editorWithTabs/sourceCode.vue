<template>
  <div
    ref="sourceCodeContainer"
    class="source-code"
    :style="{ lineHeight }"
    @wheel.passive="scrollFromMargin"
  />
</template>

<script setup lang="ts">
import {
  registerSourceView,
  captureSourceHistory,
  restoreSourceHistory
} from '../../services/documentMode'
import { computed, ref, shallowRef, markRaw, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'

import { registerSourceViewState, documentViewChanged } from '@/services/documentViewState'
import {
  findMarkdownHeadingLine,
  getMarkdownHeadingLines,
  scrollSourceEditorToLine
} from '@/util/sourceModeToc'
import { settleSourceScroll } from '@/util/readingAnchor'
import { storeToRefs } from 'pinia'
import type CodeMirror from 'codemirror'
import codeMirror, { setCursorAtFirstLine, setTextDirection } from '../../codeMirror'
import { headingInsertion } from '@/util/headingInsertion'
import { detectConfigSyntaxMode, type DocumentKind } from 'common/filesystem/fileFormats'
import { wordCount as getWordCount } from '@muyajs/core'
import { adjustCursor, isWindows } from '../../util'
import { getSourceExtraKeys } from '../../codeMirror/keybindings'
import bus from '../../bus'
import { oneDarkThemes, railscastsThemes } from '@/config'
import { resolveDocumentTheme } from 'common/theme'

interface MuyaIndexCursorLike {
  anchor: CodeMirror.Position
  focus: CodeMirror.Position
}

const props = withDefaults(defineProps<{
  markdown?: string
  muyaIndexCursor?: unknown
  textDirection: string
  documentKind?: DocumentKind
  readOnly?: boolean
}>(), {
  documentKind: 'markdown',
  readOnly: false
})

const editorStore = useEditorStore()
const preferencesStore = usePreferencesStore()

const isPlainOrConfig = () => props.documentKind !== 'markdown'
const isSourceActive = () => isPlainOrConfig() || sourceCode.value

const sourceCodeContainer = ref<HTMLDivElement | null>(null)

const editor = shallowRef<CodeMirror.Editor | null>(null)
const viewDestroyed = ref(false)
const tabId = ref<string | null>(null)
let resizeObserver: ResizeObserver | undefined
let releaseViewState: (() => void) | undefined

const {
  theme,
  sourceCode,
  sourceCodeLineNumbers,
  sourceCodeLineWrapping,
  highlightActiveLine,
  codeFontFamily,
  codeFontSize,
  lineHeight,
  documentLayout,
  texMathDollars,
  texMathGfm,
  texMathSingleBackslash,
  texMathDoubleBackslash
} = storeToRefs(preferencesStore)
const { currentFile: currentTab } = storeToRefs(editorStore)

const isValidMuyaIndexCursor = (cursor: unknown): cursor is MuyaIndexCursorLike => {
  const c = cursor as MuyaIndexCursorLike | null | undefined
  return !!(c && c.anchor && c.focus)
}

watch(
  () => props.textDirection,
  (value, oldValue) => {
    if (value !== oldValue && editor.value) {
      setTextDirection(editor.value, value)
    }
  }
)

/** Runs a change that re-measures lines and keeps the first visible line where it was. */
const keepTopLine = (cm: CodeMirror.Editor, change: () => void): void => {
  const scroller = cm.getScrollerElement()
  const line = cm.lineAtHeight(scroller.scrollTop, 'local')
  const offset = scroller.scrollTop - cm.heightAtLine(line, 'local')
  change()
  settleSourceScroll(cm, () => cm.heightAtLine(line, 'local') + offset)
}
const remeasure = (): void => {
  const cm = editor.value
  if (cm) keepTopLine(cm, () => cm.refresh())
}

watch(documentLayout, () => {
  // CodeMirror caches its geometry; re-measure after the new CSS applies.
  nextTick(remeasure)
})

watch(sourceCodeLineNumbers, (value) => {
  editor.value?.setOption('lineNumbers', value)
})

watch(sourceCodeLineWrapping, (value) => {
  const cm = editor.value
  if (cm) keepTopLine(cm, () => cm.setOption('lineWrapping', value))
})

const { immersive, immersiveHighlight } = storeToRefs(useLayoutStore())
const activeLine = computed(
  () => highlightActiveLine.value || (immersive.value && immersiveHighlight.value)
)
watch(activeLine, (value) => {
  editor.value?.setOption('styleActiveLine', value)
})

// Type changes move every line; CodeMirror has to measure again or the cursor drifts.
watch([codeFontFamily, codeFontSize, lineHeight], async () => {
  await nextTick()
  await document.fonts.ready
  remeasure()
})

// A fresh instance reads these at mount; the watch is for a preference changed
// while the source view is already open (#5446).
const markdownMathMode = () => ({
  name: 'markdown-math',
  texMathDollars: texMathDollars.value,
  texMathGfm: texMathGfm.value,
  texMathSingleBackslash: texMathSingleBackslash.value,
  texMathDoubleBackslash: texMathDoubleBackslash.value
})

const applyEditorMode = (cm: CodeMirror.Editor, content?: string): void => {
  if (props.documentKind === 'plaintext') {
    cm.setOption('mode', null)
    cm.setOption('autoCloseBrackets', false)
    cm.setOption('autoCloseTags', false)
    return
  }
  if (props.documentKind === 'config') {
    const mode = detectConfigSyntaxMode(content ?? cm.getValue())
    cm.setOption('autoCloseBrackets', false)
    cm.setOption('autoCloseTags', false)
    if (mode === 'properties') {
      const targetTabId = tabId.value
      const cmWithLoader = codeMirror as typeof codeMirror & {
        requireMode: (name: string, cont: () => void) => void
      }
      cmWithLoader.requireMode('properties', () => {
        if (!viewDestroyed.value && editor.value === cm && tabId.value === targetTabId && props.documentKind === 'config') {
          cm.setOption('mode', 'text/x-properties')
        }
      })
    } else {
      cm.setOption('mode', null)
    }
    return
  }
  cm.setOption('mode', markdownMathMode())
}

watch([texMathDollars, texMathGfm, texMathSingleBackslash, texMathDoubleBackslash], () => {
  if (props.documentKind === 'markdown') {
    editor.value?.setOption('mode', markdownMathMode())
  }
})

watch(
  () => props.documentKind,
  () => {
    if (editor.value) applyEditorMode(editor.value)
  }
)

watch(
  () => props.readOnly,
  (value) => {
    editor.value?.setOption('readOnly', !!value)
  }
)

const getMarkdownAndCursor = (cm: CodeMirror.Editor) => {
  let focus = cm.getCursor('head')
  let anchor = cm.getCursor('anchor')

  const markdown: string = cm.getValue()
  const convertToMuyaCursor = (cursor: CodeMirror.Position) => {
    const line = cm.getLine(cursor.line)
    const preLine = cm.getLine(cursor.line - 1)
    const nextLine = cm.getLine(cursor.line + 1)
    return adjustCursor(
      cursor,
      preLine,
      line,
      nextLine,
      (lineNumber) => {
        return cm.getLine(lineNumber)
      },
      cm.lineCount()
    )
  }

  anchor = convertToMuyaCursor(anchor)
  focus = convertToMuyaCursor(focus)

  // Normalize cursor that `anchor` is always before `focus` because
  // this is the expected behavior in Muya.
  if (anchor && focus && anchor.line > focus.line) {
    const tmpCursor = focus
    focus = anchor
    anchor = tmpCursor
  }
  return { cursor: { focus, anchor }, markdown }
}

const prepareTabSwitch = () => {
  if (tabId.value && editor.value) {
    const { cursor, markdown: newMarkdown } = getMarkdownAndCursor(editor.value)
    editorStore.LISTEN_FOR_CONTENT_CHANGE({
      id: tabId.value,
      markdown: newMarkdown,
      muyaIndexCursor: cursor
    })
    captureSourceHistory(
      tabId.value,
      editor.value,
      editorStore.tabs.find((tab) => tab.id === tabId.value)?.markdown
    )
    tabId.value = null
  }
}

interface FileChangePayloadLike {
  reason?: string
  id: string
  markdown?: string
  muyaIndexCursor?: unknown
}

const handleFileChange = (payload: unknown) => {
  const { id, markdown: newMarkdown, muyaIndexCursor, reason } = payload as FileChangePayloadLike
  if (reason === 'source-handoff') return
  if (!editor.value) return

  // On same-tab reload (external file change), preserve scroll across setValue.
  // Re-apply on nextTick and the next animation frame to outlast layout side-effects
  // from sibling handlers: muya editor.vue also listens for file-changed.
  // A cross-tab switch must instead commit the outgoing tab's state; the
  // fresh markdown from disk would otherwise overwrite uncommitted edits.
  const isSameTabReload = tabId.value && tabId.value === id
  const cm = editor.value
  const topLine = cm.lineAtHeight(cm.getScrollerElement().scrollTop, 'local')
  const offset = cm.getScrollerElement().scrollTop - cm.heightAtLine(topLine, 'local')
  if (!isSameTabReload) {
    prepareTabSwitch()
    tabId.value = id
  }

  if (typeof newMarkdown === 'string' && editor.value.getValue() !== newMarkdown) {
    editor.value.setValue(newMarkdown)
  }
  if (!isSameTabReload) {
    restoreSourceHistory(id, editor.value)
    applyEditorMode(editor.value, typeof newMarkdown === 'string' ? newMarkdown : editor.value.getValue())
  }

  if (isValidMuyaIndexCursor(muyaIndexCursor)) {
    const { anchor, focus } = muyaIndexCursor

    editor.value.setSelection(anchor, focus, { scroll: true })
  } else if (isSameTabReload) {
    const restoreScroll = () =>
      settleSourceScroll(cm, () => cm.heightAtLine(topLine, 'local') + offset)
    restoreScroll()
    nextTick(restoreScroll)
    requestAnimationFrame(restoreScroll)
  } else {
    setCursorAtFirstLine(editor.value)
  }
}

const handleSelectAll = () => {
  if (!isSourceActive()) {
    return
  }

  if (editor.value && editor.value.hasFocus()) {
    editor.value.execCommand('selectAll')
  } else {
    const activeElement = document.activeElement as HTMLElement | null
    const nodeName = activeElement?.nodeName
    if (nodeName === 'INPUT' || nodeName === 'TEXTAREA') {
      const selectable = activeElement as HTMLInputElement | HTMLTextAreaElement | null
      if (selectable && typeof selectable.select === 'function') {
        selectable.select()
      }
    }
  }
}

const handleUndo = () => {
  if (!isSourceActive()) {
    return
  }

  if (editor.value) {
    editor.value.execCommand('undo')
  }
}

const handleRedo = () => {
  if (!isSourceActive()) {
    return
  }

  if (editor.value) {
    editor.value.execCommand('redo')
  }
}

interface ImageActionPayload {
  id: string
  result: string
  alt: string
}

const handleImageAction = (payload: unknown) => {
  const cm = editor.value
  if (!cm) return

  const { id, result, alt } = payload as ImageActionPayload
  const value: string = cm.getValue()
  const focus = cm.getCursor('focus')
  const anchor = cm.getCursor('anchor')
  const lines: string[] = value.split('\n')
  const index = lines.findIndex((line: string) => line.indexOf(id) > 0)

  if (index > -1) {
    const oldLine = lines[index]
    lines[index] = oldLine.replace(new RegExp(`!\\[${id}\\]\\(.*\\)`), `![${alt}](${result})`)
    const newValue = lines.join('\n')
    cm.setValue(newValue)
    const match = /(!\[.*\]\(.*\))/.exec(oldLine)
    if (!match) {
      return
    }
    const range = {
      start: match.index,
      end: match.index + match[1].length
    }
    const delta = alt.length + result.length + 5 - match[1].length

    const adjustPointer = (pointer: CodeMirror.Position) => {
      if (!pointer) {
        return
      }
      if (pointer.line !== index) {
        return
      }
      if (pointer.ch <= range.start) {
        // do nothing.
      } else if (pointer.ch > range.start && pointer.ch < range.end) {
        pointer.ch = range.start + alt.length + result.length + 5
      } else {
        pointer.ch += delta
      }
    }

    adjustPointer(focus)
    adjustPointer(anchor)
    if (focus && anchor) {
      cm.setSelection(anchor, focus, { scroll: true })
    } else {
      setCursorAtFirstLine(cm)
    }
  }
}

// `cursorActivity` fires per drag step, so key the dedup on the ranges rather
// than on `getSelection()`, which copies the whole selection.
let lastSelectionKey = ''

const selectionKey = (cm: CodeMirror.Editor): string =>
  cm
    .listSelections()
    .map(({ anchor, head }) => `${anchor.line}:${anchor.ch}-${head.line}:${head.ch}`)
    .join(',')

const updateSelectionWordCount = (cm: CodeMirror.Editor) => {
  const key = selectionKey(cm)
  if (key === lastSelectionKey && editorStore.selectionWordCount != null) return
  lastSelectionKey = key

  const selectedText = cm.getSelection()
  const hasSelection = selectedText.trim().length > 0
  if (!hasSelection && editorStore.selectionWordCount == null) return

  editorStore.SET_SELECTION_WORD_COUNT(hasSelection ? getWordCount(selectedText) : null)
}

const saveContent = (cm: CodeMirror.Editor) => {
  if (props.readOnly) return
  const { cursor, markdown: newMarkdown } = getMarkdownAndCursor(cm)
  const wordCount = getWordCount(newMarkdown)
  if (!viewDestroyed.value) {
    if (tabId.value) {
      editorStore.LISTEN_FOR_CONTENT_CHANGE({
        id: tabId.value,
        markdown: newMarkdown,
        wordCount,
        muyaIndexCursor: cursor
      })
    } else {
      // This may occur during tab switching but should not occur otherwise.
      console.warn('LISTEN_FOR_CONTENT_CHANGE: Cannot commit changes because not tab id was set!')
    }
  }
}

const flushActiveEditor = (): void => {
  if (editor.value && isSourceActive() && !props.readOnly) {
    saveContent(editor.value)
  }
}

const handleInsertHeading = (level: unknown): void => {
  const cm = editor.value
  if (!cm || !isSourceActive() || props.readOnly) return
  const lines = cm.getValue().split('\n')
  const { line, blank } = headingInsertion(lines, cm.getCursor().line)
  const marker = '#'.repeat(level as number) + ' '
  const end = { line, ch: lines[line]!.length }
  cm.replaceRange(blank ? marker : '\n\n' + marker, blank ? { line, ch: 0 } : end, end)
  cm.setCursor({ line: blank ? line : line + 2, ch: marker.length })
  cm.focus()
}

let headingMarkdown = ''
let headingLines: number[] = []

const setActiveHeadingAtLine = (line: number): void => {
  if (!editor.value || isPlainOrConfig()) return
  const markdown = editor.value.getValue()
  if (markdown !== headingMarkdown) {
    headingMarkdown = markdown
    headingLines = getMarkdownHeadingLines(markdown)
  }
  let slug: string | null = null
  for (let index = 0; index < editorStore.listToc.length; index++) {
    const headingLine = headingLines[index] ?? -1
    if (headingLine < 0 || headingLine > line) break
    slug = editorStore.listToc[index].slug ?? null
  }
  editorStore.SET_ACTIVE_HEADING(slug)
}

const updateActiveHeadingFromScroll = (): void => {
  if (!editor.value) return
  const top = editor.value.getWrapperElement().getBoundingClientRect().top + 80
  const line = editor.value.lineAtHeight(top, 'window')
  setActiveHeadingAtLine(line)
}

const handleScroll = (): void => {
  updateActiveHeadingFromScroll()
  documentViewChanged()
}

// The margins beside a width-limited column are outside CodeMirror's own scroller.
const scrollFromMargin = (event: WheelEvent): void => {
  const scroller = editor.value?.getScrollerElement()
  if (scroller && !event.ctrlKey && !scroller.contains(event.target as Node))
    scroller.scrollTop += event.deltaY
}

const listenChange = (cm: CodeMirror.Editor) => {
  cm.on('cursorActivity', (instance: CodeMirror.Editor) => {
    saveContent(instance)
    updateSelectionWordCount(instance)
    setActiveHeadingAtLine(instance.getCursor().line)
  })
}

// #3580: in Source Code mode the WYSIWYG container is hidden, so the
// `scroll-to-header` bus event (emitted when a TOC entry is clicked) must scroll
// CodeMirror instead. Resolve the TOC entry to its heading line in the source.
const handleScrollToHeader = (slug: unknown) => {
  if (!editor.value) return
  const index = editorStore.listToc.findIndex((item) => item.slug === slug)
  if (index < 0) return
  const line = findMarkdownHeadingLine(editor.value.getValue(), index)
  if (line < 0) return
  scrollSourceEditorToLine(editor.value, line)
}

onMounted(() => {
  if (!currentTab.value) return
  const { id } = currentTab.value
  // Reset WYSIWYG scroll and cursor state; source mode uses different coordinates.
  currentTab.value.scrollTop = 0
  currentTab.value.cursor = undefined

  const { markdown, muyaIndexCursor, textDirection } = props
  const container = sourceCodeContainer.value
  if (!container) return
  const codeMirrorConfig: Record<string, unknown> = {
    value: markdown,
    lineNumbers: sourceCodeLineNumbers.value,
    autofocus: true,
    lineWrapping: sourceCodeLineWrapping.value,
    styleActiveLine: activeLine.value,
    readOnly: !!props.readOnly,
    extraKeys: getSourceExtraKeys(isWindows),
    direction: textDirection
  }

  const documentThemeId = resolveDocumentTheme(theme.value, preferencesStore.documentTheme)
  if (railscastsThemes.includes(documentThemeId)) {
    codeMirrorConfig.theme = 'railscasts'
  } else if (oneDarkThemes.includes(documentThemeId)) {
    codeMirrorConfig.theme = 'one-dark'
  }

  bus.on('file-loaded', handleFileChange)
  bus.on('file-changed', handleFileChange)
  bus.on('selectAll', handleSelectAll)
  bus.on('undo', handleUndo)
  bus.on('redo', handleRedo)
  bus.on('image-action', handleImageAction)
  bus.on('scroll-to-header', handleScrollToHeader)
  bus.on('flush-active-editor', flushActiveEditor)
  bus.on('insert-heading', handleInsertHeading)

  // CodeMirror's line tree relies on object identity and must not be proxied by Vue.
  const codeMirrorInstance = markRaw(codeMirror(container, codeMirrorConfig))

  tabId.value = id
  applyEditorMode(codeMirrorInstance, markdown)

  codeMirrorInstance.on('contextmenu', (_cm: CodeMirror.Editor, event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  })

  if (isValidMuyaIndexCursor(muyaIndexCursor)) {
    const { anchor, focus } = muyaIndexCursor
    codeMirrorInstance.setSelection(anchor, focus, { scroll: true })
  } else {
    setCursorAtFirstLine(codeMirrorInstance)
  }

  restoreSourceHistory(id, codeMirrorInstance)
  editor.value = codeMirrorInstance
  tabId.value = id
  updateSelectionWordCount(codeMirrorInstance)

  // Pane resizing rewraps lines without triggering CodeMirror's window-resize listener.
  let measuredWidth = 0
  resizeObserver = new ResizeObserver(([entry]) => {
    const width = entry.contentRect.width
    if (width <= 0 || width === measuredWidth) return
    measuredWidth = width
    keepTopLine(codeMirrorInstance, () => codeMirrorInstance.refresh())
    updateActiveHeadingFromScroll()
  })
  resizeObserver.observe(codeMirrorInstance.getWrapperElement())

  releaseViewState = registerSourceViewState({
    documentId: () => tabId.value,
    view: { editor: codeMirrorInstance, container: codeMirrorInstance.getScrollerElement() }
  })
  codeMirrorInstance.on('scroll', handleScroll)
  codeMirrorInstance.on('cursorActivity', documentViewChanged)
  listenChange(codeMirrorInstance)
  registerSourceView(async () => {
    if (editor.value) saveContent(editor.value)
  })
})

onBeforeUnmount(() => {
  releaseViewState?.()
  editor.value?.off('scroll', handleScroll)
  editor.value?.off('cursorActivity', documentViewChanged)
  resizeObserver?.disconnect()
  registerSourceView(null)
  if (editor.value) {
    saveContent(editor.value)
    captureSourceHistory(
      tabId.value,
      editor.value,
      editorStore.tabs.find((tab) => tab.id === tabId.value)?.markdown
    )
  }
  viewDestroyed.value = true

  bus.off('file-loaded', handleFileChange)
  bus.off('file-changed', handleFileChange)
  bus.off('selectAll', handleSelectAll)
  bus.off('undo', handleUndo)
  bus.off('redo', handleRedo)
  bus.off('image-action', handleImageAction)
  editorStore.SET_SELECTION_WORD_COUNT(null)
  lastSelectionKey = ''
  bus.off('scroll-to-header', handleScrollToHeader)
  bus.off('flush-active-editor', flushActiveEditor)
  bus.off('insert-heading', handleInsertHeading)

  if (editor.value && !isPlainOrConfig()) {
    const { cursor, markdown: newMarkdown } = getMarkdownAndCursor(editor.value)
    bus.emit('file-changed', {
      reason: 'source-handoff',
      id: tabId.value,
      markdown: newMarkdown,
      muyaIndexCursor: cursor,
      renderCursor: true
    })
  }
})
</script>

<style>
.source-code {
  height: 100%;
  box-sizing: border-box;
  overflow: hidden;
}
/* CodeMirror scrolls itself, so only the visible lines exist in the DOM. Padding, not a
   margin, limits the column: the scrollbar stays at the edge of the pane. */
.source-code .CodeMirror {
  height: 100%;
  padding-inline: max(0px, (100% - var(--editorAreaWidth)) / 2);
  background: transparent;
}
.source-code .CodeMirror-lines {
  padding-block: 54px;
}
.source-code .CodeMirror-gutters {
  border-right: none;
  background-color: transparent;
}
.source-code .CodeMirror-activeline-background,
.source-code .CodeMirror-activeline-gutter {
  background: var(--floatHoverColor);
}
/* Fade the delimiters against the formula. Dimming the inherited colour rather
   than naming one is what carries across every theme; 0.65 is the lowest value
   still clearing 3:1 in all of them, with one-dark at 3.67 setting the floor. */
.source-code .CodeMirror .cm-formatting-math {
  opacity: 0.65;
}
</style>
