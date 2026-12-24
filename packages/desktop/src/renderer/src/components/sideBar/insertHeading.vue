<template>
  <icon-tooltip
    :content="label"
    placement="right"
  >
    <!-- The span keeps the tooltip and the menu's ARIA state apart, also while disabled. -->
    <span class="insert-heading">
      <el-dropdown
        trigger="click"
        :disabled="!!reason"
        @command="choose"
      >
        <button
          type="button"
          class="plain-button insert-heading-button"
          data-action="insert-heading"
          :aria-label="label"
          :disabled="!!reason"
          @mousedown.prevent
        >
          <el-icon><Plus /></el-icon>
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item
              v-for="level in 6"
              :key="level"
              :command="level"
              :data-level="level"
            >
              {{ t(level === 1 ? 'sideBar.toc.headingTitle' : 'sideBar.toc.headingSubtitle', { level }) }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </span>
  </icon-tooltip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus } from '@element-plus/icons-vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import { useEditorStore } from '@/store/editor'
import { useLogAnalysisStore } from '@/store/logAnalysis'
import bus from '@/bus'

const { t } = useI18n()
const editorStore = useEditorStore()

// The index panel only shows for Markdown documents, so Reading mode is the one blocker.
const reason = computed(() =>
  editorStore.currentFile?.readOnly ? 'sideBar.toc.insertHeadingReadOnly' : ''
)
const label = computed(() => t(reason.value || 'sideBar.toc.insertHeading'))

const choose = (level: number): void => {
  useLogAnalysisStore().close()
  // The menu returns focus to its button as it closes: hand it to the editor afterwards.
  setTimeout(() => bus.emit('insert-heading', level), 200)
}
</script>

<style scoped>
.insert-heading {
  display: inline-flex;
}
.insert-heading-button {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 5px;
  font-size: 16px;
  color: var(--sideBarIconColor);
}
.insert-heading-button:hover:not(:disabled) {
  background: var(--sideBarItemHoverBgColor);
}
.insert-heading-button:disabled {
  opacity: 0.4;
}
.insert-heading-button:focus-visible {
  outline: 1px solid var(--focusColor);
}
</style>
