<template>
  <div
    ref="root"
    class="focus-bar"
    role="toolbar"
    :aria-label="t('focusReading.title')"
  >
    <div
      class="progress"
      role="progressbar"
      aria-valuemin="0"
      aria-valuemax="100"
      :aria-valuenow="progress"
      :aria-label="t('focusReading.progress')"
    >
      <span :style="{ width: `${progress}%` }" />
    </div>
    <span
      class="percent"
      aria-hidden="true"
    >{{ progress }}%</span>
    <span class="spacer" />
    <div
      class="size"
      role="group"
      :aria-label="t('focusReading.textSize')"
    >
      <button
        type="button"
        class="plain-button"
        data-action="focus-smaller"
        :title="t('focusReading.smaller')"
        :aria-label="t('focusReading.smaller')"
        :disabled="size <= 12"
        @click="resize(-1)"
      >
        A−
      </button>
      <output>{{ size }} px</output>
      <button
        type="button"
        class="plain-button"
        data-action="focus-larger"
        :title="t('focusReading.larger')"
        :aria-label="t('focusReading.larger')"
        :disabled="size >= sizeLimit"
        @click="resize(1)"
      >
        A+
      </button>
    </div>
    <select
      data-option="focusPreset"
      :aria-label="t('readingPreset.title')"
      :value="preset"
      @change="choosePreset(($event.target as HTMLSelectElement).value as PresetName)"
    >
      <option
        v-for="name of PRESET_NAMES"
        :key="name"
        :value="name"
      >
        {{ t(`readingPreset.${name}`) }}
      </option>
    </select>
    <label class="highlight">
      <input
        v-model="immersiveHighlight"
        type="checkbox"
        data-option="focusHighlight"
      >
      {{ t('focusReading.highlight') }}
    </label>
    <button
      type="button"
      class="plain-button exit"
      data-action="exit-focus"
      aria-keyshortcuts="Escape"
      @click="exit"
    >
      {{ t('focusReading.exit') }} <kbd>Esc</kbd>
    </button>
  </div>
</template>

<script setup lang="ts">
/** Controls of the advanced focus view. Everything changed here ends with the view. */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { getDocumentFormat } from 'common/filesystem/fileFormats'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import { keepReadingPlace } from '@/util/keepReadingPlace'
import {
  PRESET_NAMES,
  activePreset,
  presetChange,
  typographyOf,
  type PresetName,
  type Typography
} from '@/util/readingPresets'

const { t } = useI18n()
const layoutStore = useLayoutStore()
const preferencesStore = usePreferencesStore()
const { immersiveHighlight } = storeToRefs(layoutStore)
const { currentFile } = storeToRefs(useEditorStore())

const formatted = computed(
  () =>
    getDocumentFormat(currentFile.value?.pathname || currentFile.value?.filename || '')
      .usesMarkdownEngine && !(preferencesStore.sourceCode && !currentFile.value?.readOnly)
)
const size = computed(() =>
  formatted.value ? preferencesStore.fontSize : preferencesStore.codeFontSize
)
const sizeLimit = computed(() => (formatted.value ? 32 : 28))

const typography = (): Typography => typographyOf(preferencesStore)
const preset = computed(() => activePreset(typography()))
const entered = typography()
const applied: Partial<Typography> = {}

// Changes this window's state only: nothing is sent to be saved.
const override = (values: Partial<Typography>): void => {
  Object.assign(applied, values)
  keepReadingPlace(() => preferencesStore.$patch(values))
}
const resize = (step: number): void => {
  override(formatted.value ? { fontSize: size.value + step } : { codeFontSize: size.value + step })
}
const choosePreset = (name: PresetName): void => {
  if (name === 'custom' && activePreset(entered) === 'custom') override(entered)
  else override(presetChange(name, typography(), preferencesStore.readingPresetPrevious).values)
}

const exit = (): void => layoutStore.SET_IMMERSIVE(false)

// Whatever can be open owns Escape first; the engine's hover handles do not count.
const OVERLAYS = [
  '.el-overlay',
  '.el-popper',
  '.mu-float-wrapper:not(:has(> .mu-front-button, > .mu-table-drag-bar))',
  '.search-bar',
  '[role="dialog"]',
  '[role="menu"]'
].join(', ')
// Not by opacity: a dialog fading in is already open. Idle engine floats sit off screen.
const overlayOpen = (): boolean =>
  [...document.querySelectorAll(OVERLAYS)].some((element) => {
    if (!element.checkVisibility({ visibilityProperty: true })) return false
    const { bottom, right, left, top } = element.getBoundingClientRect()
    return bottom > 0 && right > 0 && left < window.innerWidth && top < window.innerHeight
  })
// Capture phase: overlays are still on screen, before their own handlers close them.
const onKeydown = (event: KeyboardEvent): void => {
  if (event.key !== 'Escape' || event.isComposing || overlayOpen()) return
  event.preventDefault()
  exit()
}

// Reading mode has no caret, so the engine marks no active block: the clicked one stands in.
const MARK = 'mc-reading-active'
const clearMark = (): void => {
  document.querySelector(`.${MARK}`)?.classList.remove(MARK)
}
const onClick = (event: MouseEvent): void => {
  if (!immersiveHighlight.value || !currentFile.value?.readOnly) return
  const block = (event.target as Element).closest('.mu-container > *')
  if (!block) return
  clearMark()
  block.classList.add(MARK)
}
watch([immersiveHighlight, () => currentFile.value?.readOnly], clearMark)

const root = ref<HTMLElement | null>(null)
const progress = ref(0)
let frame = 0
// The formatted view pads a screen below the text, so measure to the last block.
const measure = (): void => {
  frame = 0
  const scroller =
    document.querySelector<HTMLElement>('.source-code .CodeMirror-scroll') ??
    document.querySelector<HTMLElement>('.editor-component')
  const last = scroller?.querySelector('.mu-container > :last-child, .CodeMirror-sizer')
  if (!scroller || !last) return
  const end =
    last.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top + scroller.scrollTop
  const travel = end - scroller.clientHeight
  progress.value = travel > 0 ? Math.min(100, Math.round((scroller.scrollTop / travel) * 100)) : 100
}
const schedule = (): void => {
  if (!frame) frame = requestAnimationFrame(measure)
}
watch([() => currentFile.value?.id, formatted, size, preset], () => {
  void nextTick().then(schedule)
})

onMounted(() => {
  window.addEventListener('keydown', onKeydown, true)
  window.addEventListener('resize', schedule)
  document.addEventListener('click', onClick, true)
  document.addEventListener('scroll', schedule, { capture: true, passive: true })
  schedule()
  // The control that opened the view is hidden now; do not leave focus nowhere.
  if (!document.activeElement?.closest('.editor-component, .source-code'))
    root.value?.querySelector<HTMLElement>('[data-action="exit-focus"]')?.focus()
})
onBeforeUnmount(() => {
  if (root.value?.contains(document.activeElement)) {
    void nextTick().then(() =>
      document.querySelector<HTMLElement>('[data-action="focus-reading"]')?.focus()
    )
  }
  window.removeEventListener('keydown', onKeydown, true)
  window.removeEventListener('resize', schedule)
  document.removeEventListener('click', onClick, true)
  clearMark()
  document.removeEventListener('scroll', schedule, true)
  cancelAnimationFrame(frame)
  const restored: Record<string, unknown> = {}
  for (const key of Object.keys(applied) as (keyof Typography)[]) {
    // A value changed elsewhere in the meantime is the newer choice.
    if (preferencesStore[key] === applied[key]) restored[key] = entered[key]
  }
  preferencesStore.$patch(restored)
  // Also ends the view when the last document closes.
  layoutStore.SET_IMMERSIVE(false)
})
</script>

<style scoped>
.focus-bar {
  position: relative;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--mc-space-3, 12px);
  padding: 6px var(--mc-space-3, 12px);
  border-top: 1px solid var(--editorColor10);
  background: var(--editorBgColor);
  color: var(--editorColor80);
  font-size: 12px;
}
.progress {
  position: absolute;
  inset: -1px 0 auto;
  height: 2px;
  & > span {
    display: block;
    height: 100%;
    background: var(--mc-ui-accent, var(--themeColor));
  }
}
.spacer {
  flex: 1;
}
.size,
.highlight {
  display: flex;
  align-items: center;
  gap: 6px;
}
output {
  min-width: 4ch;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
button,
select {
  color: inherit;
  font: inherit;
  border-radius: 4px;
}
button {
  min-width: 24px;
  min-height: 24px;
  padding: 2px 8px;
  &:hover:not(:disabled) {
    background: var(--editorColor10);
  }
  &:disabled {
    opacity: 0.4;
  }
}
select {
  min-height: 24px;
  padding: 2px 4px;
  border: 1px solid var(--editorColor10);
  background: var(--editorBgColor);
}
/* The native list does not inherit the bar's colors in dark themes. */
option {
  background: var(--floatBgColor);
  color: var(--editorColor);
}
input {
  accent-color: var(--mc-ui-accent, var(--themeColor));
}
kbd {
  margin-inline-start: 6px;
  font: inherit;
  padding: 0 4px;
  border: 1px solid var(--editorColor30);
  border-radius: 3px;
}
</style>
