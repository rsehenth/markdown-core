<template>
  <div
    class="path-bar"
    :title="onDisk || undefined"
  >
    <span
      v-if="!onDisk"
      class="unsaved-hint"
    >{{ t('titleBar.unsavedDocument') }} —</span>
    <template
      v-for="(segment, index) of segments"
      :key="index"
    >
      <bdi
        class="segment"
        :class="{ root: index === 0 }"
      >{{ segment }}</bdi>
      <el-icon
        class="path-arrow"
        :size="11"
      >
        <ArrowRight />
      </el-icon>
    </template>
    <span
      v-if="segments.length > 1"
      class="elided"
      aria-hidden="true"
    >… ›</span>
    <bdi class="filename">{{ currentFile?.filename }}</bdi>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { ArrowRight } from '@element-plus/icons-vue'
import { PATH_SEPARATOR } from '@/config'
import { useEditorStore } from '@/store/editor'
import { pathBreadcrumb } from '../titleBar/pathBreadcrumb'

const { t } = useI18n()
const { currentFile } = storeToRefs(useEditorStore())

// Same test as the status bar: a path that was never written is not on disk yet.
const onDisk = computed(() => {
  const file = currentFile.value
  return file && !file.isPendingCreation ? file.pathname : ''
})
const segments = computed(() => pathBreadcrumb(onDisk.value ?? '', PATH_SEPARATOR))
</script>

<style scoped>
.path-bar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  height: 22px;
  padding: 0 var(--mc-space-3);
  box-sizing: border-box;
  overflow: hidden;
  border-top: 1px solid var(--editorColor10);
  background: var(--editorBgColor);
  color: var(--editorColor80);
  font-family: var(--mc-font-ui);
  font-size: 11px;
  white-space: nowrap;
  /* The bar sizes to the column, never the column to a long path. */
  container-type: inline-size;
}
/* Narrow columns squeeze the middle directories first; the root and the
   filename stay readable (GH#339) and the tooltip carries the full path. */
.segment,
.filename {
  overflow: hidden;
  text-overflow: ellipsis;
  unicode-bidi: isolate;
}
.segment {
  flex: 0 1000 auto;
  min-width: 1.5em;
}
.segment.root {
  flex-shrink: 0;
  max-width: 30%;
}
.filename {
  flex: 0 1 auto;
  min-width: 4em;
  color: var(--editorColor);
}
.path-arrow,
.unsaved-hint,
.elided {
  flex-shrink: 0;
}
.unsaved-hint {
  color: var(--editorColor);
  font-weight: 600;
}
.elided {
  display: none;
}
@container (max-width: 520px) {
  .segment:not(.root),
  .segment:not(.root) + .path-arrow {
    display: none;
  }
  .elided {
    display: inline;
  }
  .segment.root {
    max-width: 8em;
  }
}
</style>
