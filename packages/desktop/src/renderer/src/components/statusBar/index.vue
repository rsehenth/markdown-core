<template>
  <footer
    v-if="currentFile"
    class="status-bar"
  >
    <span
      class="status-item save-state"
      :class="{ unsaved: !currentFile.isSaved }"
      :title="t(saveStateKey)"
      role="status"
    >
      <span
        class="state-dot"
        aria-hidden="true"
      />
      <span class="state-label text-overflow">{{ t(saveStateKey) }}</span>
    </span>
    <span class="status-item mode">{{
      t(logStore.isActive ? 'logAnalysis.title' : `toolbar.${mode}`)
    }}</span>
    <span
      class="status-item file-format text-overflow"
      :title="currentFile.pathname"
    >
      {{ format }}
    </span>
    <span class="status-spacer" />
    <button
      v-if="offersLogAnalysis"
      type="button"
      class="plain-button log-toggle"
      data-action="log-analysis"
      :title="t(logStore.isActive ? 'logAnalysis.exit' : 'logAnalysis.title')"
      :aria-label="t('logAnalysis.title')"
      :aria-pressed="logStore.isActive"
      @click="logStore.toggle()"
    >
      <el-icon><DataAnalysis /></el-icon>
    </button>
    <button
      v-if="canGoToLine"
      type="button"
      class="plain-button status-item line-count line-count-button"
      data-action="go-to-line-status"
      :title="t('navigation.goToLine')"
      :aria-label="`${t('navigation.goToLine')} (${t('statusBar.lines', { count: lineCount })})`"
      @click="openGoToLine"
    >
      {{ t('statusBar.lines', { count: lineCount }) }}
    </button>
    <span
      v-else
      class="status-item line-count"
    >{{ t('statusBar.lines', { count: lineCount }) }}</span>
    <span
      v-if="showCharacters"
      class="status-item character-count"
    >
      {{ t('statusBar.characters', { count: currentFile.wordCount?.all ?? 0 }) }}
    </span>
    <navigation-popover />
    <view-options />
    <button
      type="button"
      class="plain-button focus-reading"
      data-action="focus-reading"
      :title="t('focusReading.enter')"
      :aria-label="t('focusReading.enter')"
      @click="layoutStore.SET_IMMERSIVE(true)"
    >
      <el-icon><Reading /></el-icon>
    </button>
    <el-dropdown
      class="layout-select"
      trigger="click"
      placement="top-end"
      popper-class="toolbar-theme-menu"
      @command="selectLayout"
    >
      <button
        type="button"
        class="plain-button layout-trigger"
        :title="t('preferences.editor.textEditor.documentLayout')"
        :aria-label="`${t('preferences.editor.textEditor.documentLayout')}: ${t(`documentLayout.${documentLayout}`)}`"
      >
        <span class="layout-name">{{ t(`documentLayout.${documentLayout}`) }}</span>
        <el-icon class="layout-icon">
          <Grid />
        </el-icon>
      </button>
      <template #dropdown>
        <el-dropdown-menu>
          <el-dropdown-item
            v-for="option of getDocumentLayoutOptions()"
            :key="option.value"
            :command="option.value"
            :class="{ current: documentLayout === option.value }"
            :aria-current="documentLayout === option.value"
          >
            {{ option.label }}
          </el-dropdown-item>
        </el-dropdown-menu>
      </template>
    </el-dropdown>
    <document-statistics
      v-if="currentFile.wordCount"
      ref="statistics"
      :pathname="currentFile.pathname"
      :word-count="currentFile.wordCount"
      :selection-word-count="selectionWordCount"
      :is-saved="currentFile.isSaved"
      :details="[format, t('statusBar.lines', { count: lineCount })]"
    />
  </footer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { DataAnalysis, Grid, Reading } from '@element-plus/icons-vue'
import { useLogAnalysisStore } from '@/store/logAnalysis'
import { useLayoutStore } from '@/store/layout'
import { useEditorStore } from '@/store/editor'
import { usePreferencesStore } from '@/store/preferences'
import { getEncodingName } from 'common/encoding'
import { getDocumentFormat } from 'common/filesystem/fileFormats'
import DocumentStatistics from '@/components/titleBar/documentStatistics.vue'
import ViewOptions from './viewOptions.vue'
import NavigationPopover from '@/components/navigationPopover/index.vue'
import bus from '@/bus'
import { documentMode } from '@/components/titleBar/documentActions'
import { getDocumentLayoutOptions } from '@/prefComponents/editor/config'

const { t } = useI18n()
const editorStore = useEditorStore()
const layoutStore = useLayoutStore()
const logStore = useLogAnalysisStore()
const { currentFile, selectionWordCount } = storeToRefs(editorStore)
const preferencesStore = usePreferencesStore()
const { sourceCode, documentLayout } = storeToRefs(preferencesStore)
const selectLayout = (value: string): void => {
  preferencesStore.SET_SINGLE_PREFERENCE({ type: 'documentLayout', value })
}

// Unchanged is not the same as saved: a new document has no file behind it yet.
const saveStateKey = computed(() => {
  const file = currentFile.value
  if (!file?.isSaved) return 'statusBar.unsaved'
  return file.pathname && !file.isPendingCreation ? 'statusBar.saved' : 'titleBar.unsavedDocument'
})

const docFormat = computed(() =>
  getDocumentFormat(currentFile.value?.pathname || currentFile.value?.filename || '')
)
const mode = computed(() =>
  documentMode(!!currentFile.value?.readOnly, sourceCode.value || !docFormat.value.usesMarkdownEngine)
)
const canGoToLine = computed(
  () =>
    logStore.isActive ||
    !docFormat.value.usesMarkdownEngine ||
    (sourceCode.value && !currentFile.value?.readOnly)
)
// Offered in place for text files; other documents reach it from the View menus.
const offersLogAnalysis = computed(
  () => logStore.isActive || !docFormat.value.usesMarkdownEngine
)
const openGoToLine = (): void => {
  bus.emit('open-go-to-line')
}
// A final newline ends the last line rather than starting another one.
const lineCount = computed(
  () => (currentFile.value?.markdown ?? '').replace(/\n$/, '').split('\n').length
)
const format = computed(() => {
  const file = currentFile.value
  if (!file) return ''
  return [
    t(docFormat.value.formatLabelKey),
    getEncodingName(file.encoding),
    String(file.lineEnding ?? '').toUpperCase()
  ]
    .filter(Boolean)
    .join(' · ')
})

// The statistics button can itself show characters; do not print the same number twice.
const statistics = ref<InstanceType<typeof DocumentStatistics> | null>(null)
const showCharacters = computed(
  () => !['character', 'all'].includes(statistics.value?.activeMetric ?? 'word')
)
</script>

<style scoped>
.log-toggle {
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  color: inherit;
}
.log-toggle:hover,
.log-toggle[aria-pressed='true'] {
  background: var(--floatHoverColor);
}
.status-bar {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  gap: var(--mc-space-3);
  height: var(--mc-statusBarHeight);
  padding: 0 var(--mc-space-3);
  box-sizing: border-box;
  border-top: 1px solid var(--editorColor10);
  background: var(--editorBgColor);
  color: var(--editorColor);
  font-family: var(--mc-font-ui);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  user-select: none;
  /* The bar sizes to the column, never the column to the bar's unwrappable items. */
  container-type: inline-size;
}
.status-spacer {
  flex: 1;
}
.file-format {
  min-width: 0;
}
.save-state {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.state-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  border: 1px solid currentColor;
}
.save-state.unsaved {
  color: var(--editorColor);
}
.save-state.unsaved .state-dot {
  border-color: var(--mc-ui-accent, var(--themeColor));
  background: var(--mc-ui-accent, var(--themeColor));
}
.status-bar :deep(.document-statistics-trigger) {
  height: 20px;
  padding: 0 6px;
  font-size: 12px;
  color: inherit;
}
.layout-select {
  color: inherit;
  font: inherit;
}
.focus-reading,
.layout-trigger {
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  color: inherit;
  font: inherit;
}
.line-count-button {
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  color: inherit;
  font: inherit;
}
.focus-reading:hover,
.layout-trigger:hover,
.line-count-button:hover {
  background: var(--floatHoverColor);
}
.layout-icon {
  display: none;
}
/* What leaves the bar stays in the statistics popover; the mode is also in the title bar. */
@container (max-width: 700px) {
  .file-format,
  .character-count {
    display: none;
  }
}
@container (max-width: 480px) {
  .mode,
  .line-count,
  .layout-name,
  /* The View menu keeps the same entry. */
  .focus-reading {
    display: none;
  }
  /* The Navigation menu stays in the command palette and menus. */
  .status-bar :deep(.navigation-trigger) {
    display: none;
  }
  .layout-icon {
    display: inline-flex;
  }
  .status-bar :deep(.document-statistics-trigger) {
    margin-right: 0;
  }
  .status-bar :deep(.document-statistics-trigger__label) {
    display: inline-block;
    max-width: 8ch;
    overflow: hidden;
    text-overflow: ellipsis;
    vertical-align: bottom;
  }
}
</style>
