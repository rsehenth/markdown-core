<template>
  <section
    class="log-analysis"
    :aria-label="t('logAnalysis.title')"
  >
    <header class="log-bar">
      <h2 class="log-title">
        <el-icon aria-hidden="true">
          <DataAnalysis />
        </el-icon>
        <span>{{ t('logAnalysis.title') }}</span>
      </h2>
      <span
        class="log-count"
        role="status"
      >{{ status }}</span>
      <span class="log-spacer" />
      <span class="log-position">{{ position }}</span>
      <button
        type="button"
        class="plain-button log-tool"
        data-action="log-previous"
        :title="t('logAnalysis.previous')"
        :aria-label="t('logAnalysis.previous')"
        :disabled="!result.occurrences.length"
        @click="step(-1)"
      >
        <el-icon><ArrowUp /></el-icon>
      </button>
      <button
        type="button"
        class="plain-button log-tool"
        data-action="log-next"
        :title="t('logAnalysis.next')"
        :aria-label="t('logAnalysis.next')"
        :disabled="!result.occurrences.length"
        @click="step(1)"
      >
        <el-icon><ArrowDown /></el-icon>
      </button>
      <el-dropdown
        trigger="click"
        placement="bottom-end"
        popper-class="toolbar-theme-menu"
        @command="runCommand"
      >
        <button
          type="button"
          class="plain-button log-tool"
          data-action="log-copy-menu"
          :title="t('logAnalysis.copyExport')"
          :aria-label="t('logAnalysis.copyExport')"
        >
          <el-icon><CopyDocument /></el-icon>
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="copyAll">
              {{ t('logAnalysis.copyDocument') }}
            </el-dropdown-item>
            <el-dropdown-item
              command="copyResults"
              :disabled="!result.visible.length"
            >
              {{ t('logAnalysis.copyResults') }}
            </el-dropdown-item>
            <el-dropdown-item
              command="export"
              :disabled="!result.visible.length"
            >
              {{ t('logAnalysis.exportResults') }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <button
        type="button"
        class="plain-button log-tool"
        data-action="log-collapse"
        :title="t(view.collapsed ? 'logAnalysis.showFilters' : 'logAnalysis.hideFilters')"
        :aria-label="t(view.collapsed ? 'logAnalysis.showFilters' : 'logAnalysis.hideFilters')"
        :aria-expanded="!view.collapsed"
        @click="view.collapsed = !view.collapsed"
      >
        <el-icon><Filter /></el-icon>
      </button>
      <button
        type="button"
        class="plain-button log-tool"
        data-action="log-close"
        :title="t('logAnalysis.exit')"
        :aria-label="t('logAnalysis.exit')"
        @click="logStore.close(tabId)"
      >
        <el-icon><Close /></el-icon>
      </button>
    </header>

    <div
      v-show="!view.collapsed"
      class="log-filters"
    >
      <div
        class="log-levels"
        role="group"
        :aria-label="t('logAnalysis.levels')"
      >
        <button
          v-for="item of levels"
          :key="item.level"
          type="button"
          class="log-level"
          :class="`log-${item.tone}`"
          :data-level="item.name"
          :aria-pressed="view.levels.includes(item.level)"
          @click="toggleLevel(item.level)"
        >
          <span class="log-level-name">{{ item.name }}</span>
          <span class="log-level-count">{{ item.count.toLocaleString(locale) }}</span>
        </button>
        <span
          v-if="!levels.length && progress === null"
          class="log-none"
        >{{ t('logAnalysis.noLevels') }}</span>
      </div>
      <input
        ref="searchInput"
        v-model="search"
        class="log-search"
        type="search"
        :placeholder="t('logAnalysis.search')"
        :aria-label="t('logAnalysis.search')"
        @keydown.enter.prevent="submitSearch($event.shiftKey)"
        @keydown.esc.prevent="search = ''"
      >
      <button
        type="button"
        class="plain-button log-action"
        data-action="log-original-line"
        :disabled="!filtered || !result.visible.length"
        :title="t('logAnalysis.originalLineHint')"
        @click="showInContext"
      >
        {{ t('logAnalysis.originalLine') }}
      </button>
      <button
        type="button"
        class="plain-button log-action"
        data-action="log-clear"
        :disabled="!filtered && !search"
        @click="clearFilters"
      >
        {{ t('logAnalysis.clearFilters') }}
      </button>
    </div>

    <div
      class="log-body"
      :style="{ lineHeight }"
    >
      <div
        ref="host"
        class="log-host"
        @dblclick="filtered && showInContext()"
      />
      <p
        v-if="progress === null && !result.visible.length"
        class="log-empty"
      >
        {{ t('logAnalysis.noResults') }}
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, markRaw, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import {
  ArrowDown,
  ArrowUp,
  Close,
  CopyDocument,
  DataAnalysis,
  Filter
} from '@element-plus/icons-vue'
import type CodeMirror from 'codemirror'
import codeMirror from '@/codeMirror'
import bus from '@/bus'
import notice from '@/services/notification'
import { useEditorStore } from '@/store/editor'
import { useLogAnalysisStore } from '@/store/logAnalysis'
import { usePreferencesStore } from '@/store/preferences'
import { copyDocumentMarkdown } from '@/components/titleBar/documentActions'
import { oneDarkThemes, railscastsThemes } from '@/config'
import { resolveDocumentTheme } from 'common/theme'
import {
  analyzeLog,
  filterLog,
  findLevel,
  findTimestamp,
  LOG_LEVELS,
  type LogAnalysis,
  type LogView
} from '@/util/logAnalysis'

const { t, locale } = useI18n()
const editorStore = useEditorStore()
const logStore = useLogAnalysisStore()
const preferencesStore = usePreferencesStore()
const {
  theme,
  documentTheme,
  sourceCodeLineNumbers,
  sourceCodeLineWrapping,
  highlightActiveLine,
  codeFontFamily,
  codeFontSize,
  lineHeight
} = storeToRefs(preferencesStore)

// The parent keys this component by tab, so one instance only ever reads one document.
const tabId = editorStore.currentFile!.id
const view = logStore.tabs[tabId]!
const file = computed(() => editorStore.tabs.find((tab) => tab.id === tabId))

const host = ref<HTMLDivElement | null>(null)
const searchInput = ref<HTMLInputElement | null>(null)
const editor = shallowRef<CodeMirror.Editor | null>(null)
const analysis = shallowRef<LogAnalysis | null>(null)
const result = shallowRef<LogView>({ visible: [], occurrences: [] })
const progress = ref<number | null>(0)
const search = ref(view.query)
const cursorLine = ref(0)
const feedback = ref('')

const filtered = computed(() => view.levels.length > 0 || view.query !== '')

const TONES: Record<string, string> = {
  FATAL: 'error',
  CRITICAL: 'error',
  ERROR: 'error',
  FAIL: 'error',
  WARN: 'warning',
  SUCCESS: 'success',
  PASS: 'success',
  INFO: 'info',
  DEBUG: 'muted',
  TRACE: 'muted'
}
// Counts always describe the whole document, never the filtered view.
const levels = computed(() =>
  LOG_LEVELS.map((name, index) => ({
    name,
    level: index + 1,
    tone: TONES[name]!,
    count: analysis.value?.counts[index] ?? 0
    // A selected level stays reachable when an external change removes its last line.
  })).filter((item) => item.count || view.levels.includes(item.level))
)

const status = computed(() => {
  if (progress.value !== null) {
    return t('logAnalysis.analyzing', { percent: Math.round(progress.value * 100) })
  }
  if (feedback.value) return feedback.value
  const total = analysis.value?.lines.length ?? 0
  return filtered.value
    ? t('logAnalysis.shownLines', {
      shown: result.value.visible.length.toLocaleString(locale.value),
      total: total.toLocaleString(locale.value)
    })
    : t('logAnalysis.totalLines', { total: total.toLocaleString(locale.value) })
})

const position = computed(() => {
  const { occurrences } = result.value
  if (!occurrences.length) return ''
  const index = occurrences.indexOf(cursorLine.value)
  return `${index < 0 ? '–' : index + 1} / ${occurrences.length}`
})

// ----- Rendering -----

let spanLine = ''
let spans: { start: number; end: number; style: string }[] = []
const spansOf = (line: string): typeof spans => {
  const found: typeof spans = []
  const needle = view.query.toLowerCase()
  if (needle) {
    const lower = line.toLowerCase()
    for (let at = lower.indexOf(needle); at >= 0; at = lower.indexOf(needle, at + needle.length)) {
      found.push({ start: at, end: at + needle.length, style: 'log-match' })
    }
  }
  const free = (start: number, end: number): boolean =>
    found.every((span) => end <= span.start || start >= span.end)
  const time = findTimestamp(line)
  if (time && free(time.start, time.end)) found.push({ ...time, style: 'log-time' })
  const level = findLevel(line)
  if (level && free(level.start, level.end)) {
    const tone = TONES[LOG_LEVELS[level.level - 1]!]!
    found.push({ start: level.start, end: level.end, style: `log-word log-${tone}` })
  }
  return found.sort((a, b) => a.start - b.start)
}

// An overlay only tokenizes the lines CodeMirror draws, so scrolling stays cheap.
const overlay = {
  token(stream: CodeMirror.StringStream): string | null {
    if (stream.sol() || stream.string !== spanLine) {
      spanLine = stream.string
      spans = spansOf(spanLine)
    }
    const span = spans.find((item) => item.end > stream.pos)
    if (!span) {
      stream.skipToEnd()
      return null
    }
    if (span.start > stream.pos) {
      stream.pos = span.start
      return null
    }
    stream.pos = span.end
    return span.style
  }
}

let currentMark: CodeMirror.LineHandle | null = null

const reveal = (row: number): void => {
  const cm = editor.value
  if (!cm || !result.value.visible.length) return
  if (currentMark) cm.removeLineClass(currentMark, 'background', 'log-current')
  cm.setCursor({ line: row, ch: 0 })
  currentMark = cm.addLineClass(row, 'background', 'log-current')
  cm.scrollIntoView({ line: row, ch: 0 }, cm.getScrollInfo().clientHeight / 3)
}

/** Row in the filtered view holding an original line, or the next one after it. */
const rowOf = (line: number): number => {
  const { visible } = result.value
  let low = 0
  let high = visible.length - 1
  while (low < high) {
    const middle = (low + high) >> 1
    if (visible[middle]! < line) low = middle + 1
    else high = middle
  }
  return low
}

const render = (): void => {
  const cm = editor.value
  const data = analysis.value
  if (!cm || !data) return
  const keep = view.line
  result.value = filterLog(data, new Set(view.levels), view.query)
  currentMark = null
  spanLine = ''
  cm.setValue(result.value.visible.map((index) => data.lines[index]).join('\n'))
  if (keep) reveal(rowOf(keep))
  else cursorLine.value = 0
  view.line = keep
}

let generation = 0
const analyze = async(): Promise<void> => {
  const run = ++generation
  progress.value = 0
  const data = await analyzeLog(file.value?.markdown ?? '', {
    cancelled: () => run !== generation,
    progress: (done) => (progress.value = done)
  })
  if (!data || run !== generation) return
  analysis.value = data
  progress.value = null
  render()
}

// ----- Actions -----

const toggleLevel = (level: number): void => {
  view.levels = view.levels.includes(level)
    ? view.levels.filter((item) => item !== level)
    : [...view.levels, level]
  render()
}

let searchTimer: ReturnType<typeof setTimeout> | undefined
const applySearch = (): void => {
  clearTimeout(searchTimer)
  if (view.query === search.value) return
  view.query = search.value
  render()
}
watch(search, () => {
  clearTimeout(searchTimer)
  searchTimer = setTimeout(applySearch, 150)
})

const step = (direction: 1 | -1): void => {
  applySearch()
  const { occurrences } = result.value
  if (!occurrences.length) return
  const next = direction > 0
    ? occurrences.find((row) => row > cursorLine.value) ?? occurrences[0]!
    : [...occurrences].reverse().find((row) => row < cursorLine.value) ??
      occurrences[occurrences.length - 1]!
  reveal(next)
}

const submitSearch = (backwards: boolean): void => step(backwards ? -1 : 1)

const clearFilters = (): void => {
  clearTimeout(searchTimer)
  search.value = ''
  view.query = ''
  view.levels = []
  render()
}

/** Restores the whole document around the line being read. */
const showInContext = (): void => {
  view.line = result.value.visible[cursorLine.value] ?? 0
  clearFilters()
  reveal(rowOf(view.line))
  editor.value?.focus()
}

const resultText = (): string => {
  const data = analysis.value!
  const text = result.value.visible.map((index) => data.lines[index]).join('\n')
  return /[\r\n]$/.test(file.value?.markdown ?? '') ? `${text}\n` : text
}

let feedbackTimer: ReturnType<typeof setTimeout> | undefined
const say = (message: string): void => {
  clearTimeout(feedbackTimer)
  feedback.value = message
  feedbackTimer = setTimeout(() => (feedback.value = ''), 1800)
}

const copy = async(content: () => string): Promise<void> => {
  const tab = file.value
  if (!tab) return
  const ok = await copyDocumentMarkdown({
    flush: () => {},
    markdown: content,
    crlf: () => tab.adjustLineEndingOnSave,
    writeText: (text) => window.electron.clipboard.writeText(text)
  })
  if (ok) return say(t('toolbar.copied'))
  notice.notify({
    title: t('toolbar.copyFailed'),
    message: t('toolbar.copyFailedDetail'),
    type: 'error',
    showConfirm: false
  })
}

const exportResults = async(): Promise<void> => {
  const tab = file.value
  if (!tab || !analysis.value) return
  try {
    const saved = await window.electron.ipcRenderer.invoke('mt::log-analysis::export', {
      content: resultText(),
      sourcePathname: tab.pathname,
      filename: tab.filename,
      encoding: { encoding: tab.encoding.encoding, isBom: tab.encoding.isBom },
      lineEnding: tab.lineEnding === 'crlf' ? 'crlf' : 'lf',
      adjustLineEndingOnSave: tab.adjustLineEndingOnSave
    })
    if (saved) say(t('logAnalysis.exported'))
  } catch (error) {
    notice.notify({
      title: t('logAnalysis.exportFailed'),
      message: String(error instanceof Error ? error.message : error).replace(
        /^Error invoking remote method '[^']+': (?:\w*Error: )?/,
        ''
      ),
      type: 'error',
      showConfirm: false
    })
  }
}

const runCommand = (command: string): void => {
  applySearch()
  if (command === 'copyAll') void copy(() => file.value!.markdown)
  else if (command === 'copyResults') void copy(resultText)
  else if (command === 'export') void exportResults()
}

// Menu commands that would otherwise reach the editor underneath.
const handleAction = (type: unknown): void => {
  if (type === 'find') {
    view.collapsed = false
    void nextTick(() => searchInput.value?.select())
  } else if (type === 'findNext') step(1)
  else if (type === 'findPrev') step(-1)
}
const handleSelectAll = (): void => {
  if (editor.value?.hasFocus()) editor.value.execCommand('selectAll')
}

// ----- Lifecycle -----

const codeTheme = (): string => {
  const id = resolveDocumentTheme(theme.value, documentTheme.value)
  if (railscastsThemes.includes(id)) return 'railscasts'
  return oneDarkThemes.includes(id) ? 'one-dark' : 'default'
}
watch([theme, documentTheme], () => void nextTick(() => editor.value?.setOption('theme', codeTheme())))
watch(sourceCodeLineNumbers, (value) => editor.value?.setOption('lineNumbers', value))
watch(sourceCodeLineWrapping, (value) => editor.value?.setOption('lineWrapping', value))
watch(highlightActiveLine, (value) => editor.value?.setOption('styleActiveLine', value))
watch([codeFontFamily, codeFontSize, lineHeight], async() => {
  await nextTick()
  await document.fonts.ready
  editor.value?.refresh()
})
// An external reload replaces the document under the view.
watch(() => file.value?.markdown, () => void analyze())

let resizeObserver: ResizeObserver | undefined

onMounted(() => {
  if (!host.value) return
  const cm = markRaw(codeMirror(host.value, {
    value: '',
    // Explicit: CodeMirror otherwise falls back to whichever syntax mode registered first.
    mode: null,
    readOnly: true,
    lineNumbers: sourceCodeLineNumbers.value,
    // Filtered rows keep the numbers they have in the document.
    lineNumberFormatter: (row: number) => String((result.value.visible[row - 1] ?? row - 1) + 1),
    lineWrapping: sourceCodeLineWrapping.value,
    styleActiveLine: highlightActiveLine.value,
    theme: codeTheme(),
    direction: (preferencesStore.textDirection || 'ltr') as 'ltr' | 'rtl'
  }))
  cm.addOverlay(overlay)
  cm.on('cursorActivity', () => {
    cursorLine.value = cm.getCursor().line
    view.line = result.value.visible[cursorLine.value] ?? 0
  })
  cm.on('contextmenu', (_cm: CodeMirror.Editor, event: Event) => event.preventDefault())
  editor.value = cm
  cm.focus()

  resizeObserver = new ResizeObserver(() => cm.refresh())
  resizeObserver.observe(host.value)
  logStore.registerViewer({
    info: () => ({
      lineCount: analysis.value?.lines.length ?? 0,
      currentLine: (result.value.visible[cursorLine.value] ?? 0) + 1
    }),
    goToLine: (line) => {
      view.line = line - 1
      if (!result.value.visible.includes(line - 1)) clearFilters()
      reveal(rowOf(line - 1))
      cm.focus()
    }
  })
  bus.on('log-analysis-action', handleAction)
  bus.on('selectAll', handleSelectAll)
  void analyze()
})

onBeforeUnmount(() => {
  generation++
  clearTimeout(searchTimer)
  clearTimeout(feedbackTimer)
  resizeObserver?.disconnect()
  logStore.registerViewer(null)
  bus.off('log-analysis-action', handleAction)
  bus.off('selectAll', handleSelectAll)
})
</script>

<style>
.log-analysis {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  background: var(--editorBgColor);
  color: var(--editorColor);
  /* Same tone recipe as semantic highlighting: readable on light and dark documents. */
  --log-tone-l: clamp(0.4, (l - 0.6) * 1000, 0.88);
  & .log-bar,
  & .log-filters {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: var(--mc-space-2);
    padding: var(--mc-space-1) var(--mc-space-3);
    border-bottom: 1px solid var(--editorColor10);
    font-family: var(--mc-font-ui);
    font-size: 12px;
  }
  & .log-title {
    display: flex;
    align-items: center;
    gap: var(--mc-space-1);
    margin: 0;
    font-size: 12px;
    font-weight: 600;
  }
  & .log-count,
  & .log-position,
  & .log-none {
    color: var(--editorColor60);
    font-variant-numeric: tabular-nums;
  }
  & .log-spacer {
    flex: 1;
  }
  & .log-tool {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 26px;
    height: 24px;
    border-radius: 4px;
    color: inherit;
  }
  & .log-action {
    height: 24px;
    padding: 0 var(--mc-space-2);
    border-radius: 4px;
    color: inherit;
  }
  & .log-tool:hover:not(:disabled),
  & .log-action:hover:not(:disabled),
  & .log-tool[aria-expanded='true'] {
    background: var(--floatHoverColor);
  }
  & :is(.log-tool, .log-action):disabled {
    opacity: 0.4;
    cursor: default;
  }
  & :is(button, input):focus-visible {
    outline: 2px solid var(--themeColor);
    outline-offset: -1px;
  }
  & .log-levels {
    display: flex;
    flex: 1 1 260px;
    flex-wrap: wrap;
    gap: var(--mc-space-1);
  }
  & .log-level {
    display: inline-flex;
    gap: var(--mc-space-1);
    height: 24px;
    align-items: center;
    padding: 0 var(--mc-space-2);
    border: 1px solid var(--editorColor10);
    border-radius: 12px;
    background: transparent;
    font: inherit;
    color: var(--editorColor);
    cursor: pointer;
  }
  & .log-level:hover {
    background: var(--floatHoverColor);
  }
  /* Pressed state is weight and border as well as tint, not colour alone. */
  & .log-level[aria-pressed='true'] {
    border-color: currentcolor;
    background: color-mix(in srgb, currentcolor 12%, transparent);
    box-shadow: inset 0 0 0 1px currentcolor;
  }
  & .log-level-name {
    font-weight: 600;
  }
  & .log-level-count {
    color: var(--editorColor);
    font-variant-numeric: tabular-nums;
  }
  & .log-level.log-error,
  & .cm-log-word.cm-log-error {
    color: oklch(from var(--editorColor) var(--log-tone-l) 0.14 25deg / 100%);
  }
  & .log-level.log-warning,
  & .cm-log-word.cm-log-warning {
    color: oklch(from var(--editorColor) var(--log-tone-l) 0.11 75deg / 100%);
  }
  & .log-level.log-success,
  & .cm-log-word.cm-log-success {
    color: oklch(from var(--editorColor) var(--log-tone-l) 0.12 150deg / 100%);
  }
  & .log-level.log-info,
  & .cm-log-word.cm-log-info {
    color: oklch(from var(--editorColor) var(--log-tone-l) 0.12 250deg / 100%);
  }
  & .log-search {
    width: 200px;
    height: 24px;
    box-sizing: border-box;
    padding: 0 var(--mc-space-2);
    border: 1px solid var(--editorColor30);
    border-radius: 4px;
    background: transparent;
    font: inherit;
    color: var(--editorColor);
  }
  & .log-body {
    position: relative;
    flex: 1;
    min-height: 0;
  }
  & .log-host,
  & .CodeMirror {
    height: 100%;
  }
  & .CodeMirror {
    background: transparent;
  }
  & .CodeMirror-gutters {
    border-right: none;
    background-color: transparent;
  }
  & .CodeMirror-activeline-background,
  & .CodeMirror-activeline-gutter {
    background: var(--floatHoverColor);
  }
  & .log-current {
    background: color-mix(in srgb, var(--themeColor) 16%, transparent);
  }
  & .cm-log-word {
    font-weight: 700;
    background-color: color-mix(in srgb, currentcolor 8%, transparent);
  }
  & .cm-log-time {
    color: var(--editorColor60);
  }
  & .cm-log-match {
    background-color: color-mix(in srgb, var(--themeColor) 30%, transparent);
    text-decoration: underline;
  }
  & .log-empty {
    position: absolute;
    inset: 0;
    z-index: 3;
    margin: 0;
    padding: var(--mc-space-6, 24px);
    background: var(--editorBgColor);
    color: var(--editorColor60);
    font-family: var(--mc-font-ui);
    text-align: center;
  }
}
</style>
