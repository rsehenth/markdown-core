<template>
  <div
    class="editor-with-tabs"
    :style="{ 'max-width': `calc(100vw - ${effectiveSideBarWidth}px)`, '--editor-min-width': `${MIN_EDITOR_WIDTH}px` }"
  >
    <tabs v-show="showTabBar" />
    <div class="container">
      <document-outline v-show="documentFormat.usesMarkdownEngine" />
      <div class="document-body">
        <editor
          v-if="hasMountedMarkdownEditor"
          v-show="documentFormat.usesMarkdownEngine"
          :markdown="markdown"
          :cursor="cursor"
          :text-direction="textDirection"
          :platform="platform"
        />
        <source-code
          v-if="showSourceEditor"
          :markdown="markdown"
          :muya-index-cursor="muyaIndexCursor"
          :text-direction="textDirection"
          :document-kind="documentFormat.kind"
          :read-only="currentFileReadOnly"
        />
      </div>
    </div>
    <tab-notifications />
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
import { MIN_EDITOR_WIDTH } from '@/util/editorLayout'
import DocumentOutline from './outline.vue'
import Tabs from './tabs.vue'
import Editor from './editor.vue'
import SourceCode from './sourceCode.vue'
import TabNotifications from './notifications.vue'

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

const { effectiveSideBarWidth } = storeToRefs(useLayoutStore())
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
  display: flex;
  flex-direction: column;

  overflow: hidden;
  background: var(--editorBgColor);
  & > .container {
    display: flex;
    position: relative;
    min-height: 0;
    flex: 1;
    overflow-x: auto;
    overflow-y: hidden;
  }
}
.document-body {
  flex: 1;
  min-width: var(--editor-min-width);
  container-type: inline-size;
  height: 100%;
  overflow: hidden;
}
.container:has(.is-resizing) {
  cursor: col-resize;
  user-select: none;
}
</style>
