<template>
  <el-popover
    v-model:visible="visible"
    trigger="click"
    placement="top-end"
    :width="300"
    :show-arrow="false"
    popper-class="view-options-popover"
    @show="fields?.loadFonts()"
    @after-enter="panel?.querySelector<HTMLInputElement>('input:checked')?.focus()"
  >
    <template #reference>
      <button
        ref="trigger"
        type="button"
        class="plain-button view-options-trigger"
        :title="t('statusBar.viewOptions')"
        :aria-label="t('statusBar.viewOptions')"
        aria-haspopup="dialog"
        :aria-expanded="visible"
      >
        <el-icon><View /></el-icon>
      </button>
    </template>

    <div
      ref="panel"
      class="view-options"
      role="dialog"
      :aria-label="t('statusBar.viewOptions')"
      @keydown.esc="close"
    >
      <view-option-fields ref="fields" />
      <button
        type="button"
        class="plain-button focus-entry"
        data-action="log-analysis-menu"
        :aria-pressed="logStore.isActive"
        @click="toggleLogAnalysis"
      >
        <el-icon><DataAnalysis /></el-icon>
        {{ t(logStore.isActive ? 'logAnalysis.exit' : 'logAnalysis.title') }}
      </button>
      <button
        type="button"
        class="plain-button focus-entry"
        data-action="focus-reading-menu"
        @click="enterFocus"
      >
        <el-icon><Reading /></el-icon>
        {{ t('focusReading.enter') }}
      </button>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { DataAnalysis, Reading, View } from '@element-plus/icons-vue'
import { useLogAnalysisStore } from '@/store/logAnalysis'
import { useLayoutStore } from '@/store/layout'
import ViewOptionFields from './viewOptionFields.vue'

const { t } = useI18n()
const layoutStore = useLayoutStore()
const logStore = useLogAnalysisStore()

const visible = ref(false)
// The panel is teleported, so focus has to be moved in and handed back by hand.
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLDivElement | null>(null)
const fields = ref<InstanceType<typeof ViewOptionFields> | null>(null)
const close = (): void => {
  visible.value = false
  trigger.value?.focus()
}
const toggleLogAnalysis = (): void => {
  visible.value = false
  logStore.toggle()
}
const enterFocus = (): void => {
  visible.value = false
  layoutStore.SET_IMMERSIVE(true)
}
</script>

<style scoped>
.view-options-trigger {
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  color: inherit;
}
.view-options-trigger:hover {
  background: var(--floatHoverColor);
}
.focus-entry {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 28px;
  margin-top: 8px;
  padding: 4px 6px;
  border-radius: 6px;
  color: inherit;
}
.focus-entry:hover {
  background: var(--floatHoverColor);
}
</style>

<style>
.view-options-popover.el-popover.el-popper {
  padding: 16px;
  border: 1px solid var(--floatBorderColor);
  border-radius: 10px;
  background: var(--floatBgColor);
  box-shadow: var(--floatShadow);
  color: var(--editorColor);
}
</style>
