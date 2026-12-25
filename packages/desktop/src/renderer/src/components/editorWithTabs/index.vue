<template>
  <div
    class="editor-with-tabs"
    :class="[
      `layout-${immersive ? 'focus' : documentLayout}`,
      {
        immersive,
        'line-guides': lineGuides,
        // Applied only away from the engine defaults, so untouched profiles look as before.
        'paragraph-spacing': paragraphSpacing !== 0.5,
        'page-margin': pageMargin !== 50
      }
    ]"
    :style="{
      'max-width': `calc(100vw - ${effectiveSideBarWidth}px)`,
      '--editor-min-width': `${MIN_EDITOR_WIDTH}px`,
      '--mc-paragraph-spacing': `${paragraphSpacing}em`,
      '--mc-page-margin': `${pageMargin}px`
    }"
  >
    <tabs v-show="showTabBar && !immersive" />
    <div class="container">
      <document-outline v-show="documentFormat.usesMarkdownEngine && !focusLayout && !logAnalysisActive" />
      <div class="document-body">
        <editor
          v-if="hasMountedMarkdownEditor"
          v-show="documentFormat.usesMarkdownEngine"
          :markdown="markdown"
          :cursor="cursor"
          :text-direction="textDirection"
          :platform="platform"
          :inert="logAnalysisActive || undefined"
        />
        <source-code
          v-if="showSourceEditor"
          :markdown="markdown"
          :muya-index-cursor="muyaIndexCursor"
          :text-direction="textDirection"
          :document-kind="documentFormat.kind"
          :read-only="currentFileReadOnly"
          :inert="logAnalysisActive || undefined"
        />
        <!-- Lies over the editor, which keeps its text, history, cursor and scroll. -->
        <log-analysis
          v-if="logAnalysisActive"
          :key="currentTabId"
        />
      </div>
      <go-to-line />
    </div>
    <tab-notifications />
    <format-panel v-if="formatPanelShown && !logAnalysisActive" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import log from 'electron-log'
import { getDocumentFormat } from 'common/filesystem/fileFormats'
import bus from '@/bus'
import notice from '@/services/notification'
import Printer from '@/services/printService'
import { plainTextHtml } from '@/util/plainTextHtml'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import { MIN_EDITOR_WIDTH } from '@/util/editorLayout'
import DocumentOutline from './outline.vue'
import Tabs from './tabs.vue'
import Editor from './editor.vue'
import SourceCode from './sourceCode.vue'
import TabNotifications from './notifications.vue'
import FormatPanel from '@/components/formatPanel/index.vue'
import LogAnalysis from '@/components/logAnalysis/index.vue'
import { useLogAnalysisStore } from '@/store/logAnalysis'
import GoToLine from '@/components/goToLine/index.vue'

const props = defineProps<{
  markdown: string
  // Tab cursor payloads cross the store boundary as unknown.
  cursor: unknown
  muyaIndexCursor?: unknown
  sourceCode: boolean
  currentFilePath?: string
  currentFileReadOnly?: boolean
  showTabBar: boolean
  textDirection: string
  platform: string
}>()

const { effectiveSideBarWidth, focusLayout, formatPanelShown, immersive } =
  storeToRefs(useLayoutStore())
const { documentLayout, lineGuides, paragraphSpacing, pageMargin } =
  storeToRefs(usePreferencesStore())
const { t } = useI18n()

const documentFormat = computed(() => getDocumentFormat(props.currentFilePath))
// Delay mounting Muya until a Markdown document is opened so plain-text and
// configuration files never instantiate or parse through the Markdown engine.
const hasMountedMarkdownEditor = ref(documentFormat.value.usesMarkdownEngine)
watch(
  () => documentFormat.value.usesMarkdownEngine,
  (usesMarkdown) => {
    if (usesMarkdown) hasMountedMarkdownEditor.value = true
  }
)
const showSourceEditor = computed(
  () => !documentFormat.value.usesMarkdownEngine || props.sourceCode
)

// Markdown tabs are exported by editor.vue; other formats never reach Muya.
const editorStore = useEditorStore()
const { isActive: logAnalysisActive } = storeToRefs(useLogAnalysisStore())
const currentTabId = computed(() => editorStore.currentFile?.id)
const printer = new Printer()
const exportPlainText = async(options: unknown): Promise<void> => {
  const { type, pageSize, pageSizeWidth, pageSizeHeight, isLandscape } = options as {
    type: 'pdf' | 'print' | 'styledHtml'
    pageSize?: string
    pageSizeWidth?: number
    pageSizeHeight?: number
    isLandscape?: boolean
  }
  if (documentFormat.value.usesMarkdownEngine) return
  editorStore.flushActiveEditor()
  const content = plainTextHtml(editorStore.currentFile?.markdown ?? '', props.textDirection)
  if (type === 'styledHtml') {
    editorStore.EXPORT({
      type,
      content: `<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">${content}`
    })
    return
  }
  try {
    await printer.renderMarkdown(content, props.textDirection)
    if (type === 'print') editorStore.PRINT_RESPONSE()
    else editorStore.EXPORT({ type, pageOptions: { pageSize, pageSizeWidth, pageSizeHeight, isLandscape } })
  } catch (err) {
    log.error('Failed to print document:', err)
    notice.notify({ title: t('editor.print.failed'), type: 'error', message: t('editor.export.error') })
    printer.clearup()
  }
}
const clearPrintContainer = (): void => printer.clearup()
onMounted(() => {
  bus.on('export', exportPlainText)
  bus.on('print-service-clearup', clearPrintContainer)
})
onBeforeUnmount(() => {
  bus.off('export', exportPlainText)
  bus.off('print-service-clearup', clearPrintContainer)
  printer.clearup()
})
</script>

<style scoped>
.editor-with-tabs {
  position: relative;
  height: 100%;
  flex: 1;
  min-width: 0;
  container-type: inline-size;
  /* A grid keeps the formatting panel beside `.container` without a wrapper. */
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: auto minmax(0, 1fr) auto;

  overflow: hidden;
  background: var(--editorBgColor);
  & > .editor-tabs {
    grid-area: 1 / 1 / 2 / -1;
  }
  & > .editor-notifications {
    grid-area: 3 / 1 / 4 / -1;
  }
  & > .format-panel {
    grid-area: 2 / 2;
    min-height: 0;
  }
  & > .container {
    grid-area: 2 / 1;
    display: flex;
    position: relative;
    min-height: 0;
    flex: 1;
    overflow-x: auto;
    overflow-y: hidden;
  }
}
/* With no room for both, the panel lies over the document instead of squeezing it. */
@container (max-width: 780px) {
  .editor-with-tabs > .format-panel {
    grid-area: 2 / 1 / 3 / -1;
    justify-self: end;
    z-index: 6;
    background: var(--floatBgColor);
    box-shadow: var(--floatShadow);
  }
  /* The find bar sits in the same corner and must stay reachable. */
  .editor-with-tabs:has(.search-bar:not([style*='display: none'])) > .format-panel {
    display: none;
  }
}
.document-body {
  position: relative;
  flex: 1;
  min-width: var(--editor-min-width);
  container-type: inline-size;
  height: 100%;
  overflow: hidden;
}
/* Layouts only re-flow the document column: no theme or file content changes.
   Document and Focus keep the theme width and the user's maximum width. */
.editor-with-tabs.layout-wide,
.editor-with-tabs.layout-technical {
  --editorAreaWidth: 100%;
  --editor-area-width: 100%;
}
.layout-technical :deep(.mu-container) {
  margin-inline: 0;
  padding-top: 8px;
}
.layout-technical :deep(.source-code .CodeMirror-lines) {
  padding-block: 4px;
}
.container:has(.is-resizing) {
  cursor: col-resize;
  user-select: none;
}
</style>

<style>
.paragraph-spacing
  .mu-container
  :is(p, blockquote, ul, ol, dl, table, figure:not(.mu-table)):not(li *) {
  margin-block: var(--mc-paragraph-spacing);
}
/* Inside a list the spacing may only tighten, so items stay together; tight lists stay tight. */
.paragraph-spacing
  .mu-container
  li
  :is(p, blockquote, ul, ol, dl, table, figure:not(.mu-table)):not(.mu-tight-list > li > p) {
  margin-block: min(var(--mc-paragraph-spacing), 0.5em);
}
/* The extra 24px on the left holds the block handle and heading controls. */
.page-margin .mu-container {
  padding-inline: calc(var(--mc-page-margin) + 24px) var(--mc-page-margin);
}

/* Focus reading: never dim everything, and let a block clicked in Reading mode win. */
/* The variable keeps `:has()` off a `> *` subject, which made Chromium restyle the
   whole document on every keystroke, even outside focus reading. */
.immersive .mu-focus-mode .mu-container:not(:has(> .mu-active, > .mc-reading-active)) {
  --mu-focus-dim: 1;
}
.immersive .mu-focus-mode .mu-container > .mc-reading-active {
  opacity: 1;
}
.immersive .mu-focus-mode .mu-container:has(> .mc-reading-active) > .mu-active:not(.mc-reading-active) {
  opacity: 0.25;
}

/* One repeating gradient per text block, one period per visual row: no extra
   elements, nothing to measure, and the browser only paints what shows. The rule
   sits 1px above the row edge; on the edge itself sub-pixel snapping drops it.
   h1 and h2 are left out because themes already underline them. */
.line-guides
  :is(
    .source-code pre.CodeMirror-line,
    .source-code pre.CodeMirror-line-like,
    .log-analysis pre.CodeMirror-line,
    .log-analysis pre.CodeMirror-line-like,
    .mu-container p.mu-paragraph,
    .mu-container .mu-atx-heading:not(h1, h2),
    .mu-container pre.mu-code-block code.mu-code
  ) {
  background-image: repeating-linear-gradient(
    to bottom,
    transparent 0 calc(1lh - 2px),
    var(--editorColor10) 0 calc(1lh - 1px),
    transparent 0 1lh
  );
  background-origin: content-box;
  background-clip: content-box;
}
</style>
