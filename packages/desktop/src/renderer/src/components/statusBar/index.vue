<template>
  <footer
    v-if="currentFile"
    class="status-bar"
  >
    <span
      class="status-item save-state"
      :class="{ unsaved: !currentFile.isSaved }"
      role="status"
    >
      <span
        class="state-dot"
        aria-hidden="true"
      />
      {{ t(currentFile.isSaved ? 'statusBar.saved' : 'statusBar.unsaved') }}
    </span>
    <span class="status-item mode">{{ t(`toolbar.${mode}`) }}</span>
    <span
      class="status-item file-format text-overflow"
      :title="currentFile.pathname"
    >
      {{ format }}
    </span>
    <span class="status-spacer" />
    <span class="status-item line-count">{{ t('statusBar.lines', { count: lineCount }) }}</span>
    <span
      v-if="showCharacters"
      class="status-item character-count"
    >
      {{ t('statusBar.characters', { count: currentFile.wordCount?.all ?? 0 }) }}
    </span>
    <document-statistics
      v-if="currentFile.wordCount"
      ref="statistics"
      :pathname="currentFile.pathname"
      :word-count="currentFile.wordCount"
      :selection-word-count="selectionWordCount"
      :is-saved="currentFile.isSaved"
    />
  </footer>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { useEditorStore } from '@/store/editor'
import { usePreferencesStore } from '@/store/preferences'
import { getEncodingName } from 'common/encoding'
import { getDocumentFormat } from 'common/filesystem/fileFormats'
import DocumentStatistics from '@/components/titleBar/documentStatistics.vue'
import { documentMode } from '@/components/titleBar/documentActions'

const { t } = useI18n()
const editorStore = useEditorStore()
const { currentFile, selectionWordCount } = storeToRefs(editorStore)
const { sourceCode } = storeToRefs(usePreferencesStore())

const docFormat = computed(() =>
  getDocumentFormat(currentFile.value?.pathname || currentFile.value?.filename || '')
)
const mode = computed(() =>
  documentMode(!!currentFile.value?.readOnly, sourceCode.value || !docFormat.value.usesMarkdownEngine)
)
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
@media (max-width: 760px) {
  .file-format,
  .character-count {
    display: none;
  }
}
</style>
