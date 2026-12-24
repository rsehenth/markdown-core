<template>
  <div
    v-show="visible"
    class="go-to-line-bar"
    role="dialog"
    :aria-label="t('navigation.goToLine')"
  >
    <div class="content">
      <span class="label">{{ t('navigation.goToLine') }}</span>
      <input
        ref="input"
        v-model="value"
        class="line-input"
        type="text"
        inputmode="numeric"
        :placeholder="t('navigation.goToLinePlaceholder')"
        :aria-label="t('navigation.goToLinePlaceholder')"
        :aria-invalid="!!error"
        :aria-describedby="error ? 'go-to-line-error' : undefined"
        @keydown="handleKeydown"
      >
      <span class="range">{{ t('navigation.goToLineRange', { count: lineCount }) }}</span>
      <button
        type="button"
        class="plain-button go"
        @click="confirm"
      >
        {{ t('navigation.go') }}
      </button>
      <button
        type="button"
        class="plain-button close"
        :aria-label="`${t('dialog.close')} (Escape)`"
        aria-keyshortcuts="Escape"
        @click="close"
      >
        <el-icon :size="14">
          <Close />
        </el-icon>
      </button>
    </div>
    <p
      v-if="error"
      id="go-to-line-error"
      class="error"
      role="alert"
    >
      {{ error }}
    </p>
  </div>
</template>

<script setup lang="ts">
/** Compact Go to Line prompt for Source mode and text/configuration files. */
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Close } from '@element-plus/icons-vue'
import bus from '@/bus'
import notice from '@/services/notification'
import { useEditorStore } from '@/store/editor'
import { useLogAnalysisStore } from '@/store/logAnalysis'
import { useNavigationStore } from '@/store/navigation'
import { getSourceEditorInfo } from '@/services/viewNavigation'

const { t } = useI18n()
const editorStore = useEditorStore()
const navigationStore = useNavigationStore()
const logStore = useLogAnalysisStore()

const visible = ref(false)
const value = ref('')
const lineCount = ref(0)
const error = ref('')
const input = ref<HTMLInputElement | null>(null)

const open = (): void => {
  const info = logStore.getViewer()?.info() ?? getSourceEditorInfo()
  if (!info) {
    void notice.notify({
      title: t('navigation.goToLine'),
      message: t('navigation.goToLineUnavailable'),
      type: 'warning',
      showConfirm: false,
      time: 3000
    })
    return
  }
  lineCount.value = info.lineCount
  value.value = String(info.currentLine)
  error.value = ''
  visible.value = true
  void nextTick().then(() => {
    input.value?.focus()
    input.value?.select()
  })
}

const close = (): void => {
  visible.value = false
  error.value = ''
}

const confirm = (): void => {
  const text = value.value.trim()
  if (!/^\d+$/.test(text)) {
    error.value = t('navigation.goToLineError', { count: lineCount.value })
    return
  }
  const line = Number(text)
  if (line < 1 || line > lineCount.value) {
    error.value = t('navigation.goToLineError', { count: lineCount.value })
    return
  }
  const viewer = logStore.getViewer()
  viewer?.goToLine(line)
  const applied = viewer ? line : navigationStore.goToLine(line)
  if (applied === null) {
    error.value = t('navigation.goToLineUnavailable')
    return
  }
  close()
}

const handleKeydown = (event: KeyboardEvent): void => {
  if (event.isComposing) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  } else if (event.key === 'Enter') {
    event.preventDefault()
    confirm()
  }
}

watch(
  () => editorStore.currentFile?.id,
  () => {
    if (visible.value) close()
  }
)

onMounted(() => {
  bus.on('open-go-to-line', open)
})

onBeforeUnmount(() => {
  bus.off('open-go-to-line', open)
})
</script>

<style scoped>
.go-to-line-bar {
  position: absolute;
  top: 0;
  right: 20px;
  z-index: 999;
  min-width: 330px;
  padding: 4px 8px;
  border: 1px solid var(--floatBorderColor);
  border-radius: 3px;
  background: var(--floatBgColor);
  box-shadow: var(--floatShadow);
  color: var(--editorColor);
}
.content {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
}
.label {
  font-size: 12px;
  white-space: nowrap;
}
.line-input {
  width: 72px;
  height: 24px;
  padding: 0 6px;
  border: 1px solid var(--inputBgColor);
  border-radius: 3px;
  outline: none;
  background: var(--inputBgColor);
  color: var(--editorColor);
  font: inherit;
  font-size: 13px;
  text-align: end;
  font-variant-numeric: tabular-nums;
}
.line-input:focus {
  border-color: var(--mc-ui-accent, var(--themeColor));
}
.line-input[aria-invalid='true'] {
  border-color: var(--notificationErrorBg);
}
.range {
  flex: 1;
  color: var(--editorColor80);
  font-size: 12px;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.go {
  min-height: 24px;
  padding: 2px 8px;
  border-radius: 4px;
  color: inherit;
  font: inherit;
  font-size: 12px;
}
.go:hover,
.close:hover {
  background: var(--floatHoverColor);
}
.close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  border-radius: 4px;
  color: var(--sideBarIconColor);
}
.error {
  margin: 0;
  padding: 0 0 4px;
  color: var(--notificationErrorBg);
  font-size: 12px;
}
button:focus-visible {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: 1px;
}
</style>
