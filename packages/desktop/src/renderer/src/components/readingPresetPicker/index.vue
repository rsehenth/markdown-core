<template>
  <fieldset class="presets">
    <legend class="heading">
      {{ t('readingPreset.title') }}
    </legend>
    <label
      v-for="option of presetOptions"
      :key="option.name"
      class="preset"
    >
      <input
        type="radio"
        :name="presetGroup"
        :data-preset="option.name"
        :value="option.name"
        :checked="preset === option.name"
        @change="choosePreset(option.name)"
      >
      <span
        class="sample"
        aria-hidden="true"
        :style="option.style"
      >Aa</span>
      <span class="preset-name">{{ t(`readingPreset.${option.name}`) }}</span>
      <span class="preset-values">{{ option.values }}</span>
    </label>
  </fieldset>
</template>

<script setup lang="ts">
/** The reading preset group of the formatting panel, the View menu and Preferences. */
import { computed, useId } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { usePreferencesStore } from '@/store/preferences'
import {
  PRESET_NAMES,
  READING_PRESETS,
  activePreset,
  presetChange,
  typographyOf,
  type PresetName,
  type Typography
} from '@/util/readingPresets'

const { t } = useI18n()
// Several of these can be mounted; radios sharing a name would uncheck each other.
const presetGroup = useId()
const preferencesStore = usePreferencesStore()
const { readingPresetPrevious } = storeToRefs(preferencesStore)

const preset = computed(() => activePreset(typographyOf(preferencesStore)))
// Custom previews what choosing it would bring back.
const presetOptions = computed(() =>
  PRESET_NAMES.map((name) => {
    const custom = () => {
      const current = typographyOf(preferencesStore)
      return { ...current, ...presetChange('custom', current, readingPresetPrevious.value).values }
    }
    const values: Typography = name === 'custom' ? custom() : READING_PRESETS[name]
    return {
      name,
      values: `${values.fontSize} px · ${values.lineHeight}`,
      style: { fontFamily: values.editorFontFamily, fontSize: `${values.fontSize}px` }
    }
  })
)
const choosePreset = (name: PresetName): void => {
  const change = presetChange(name, typographyOf(preferencesStore), readingPresetPrevious.value)
  const values: Record<string, unknown> = { ...change.values }
  if (change.previous) values.readingPresetPrevious = { ...change.previous }
  if (Object.keys(values).length > 0) preferencesStore.SET_PREFERENCES(values)
}
</script>

<style scoped>
.presets {
  margin: 0 0 var(--mc-space-2, 8px);
  min-width: 0;
  padding: 0;
  border: 0;
  & .heading {
    padding: 0;
    margin-bottom: 4px;
  }
}
.preset {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--mc-space-2, 8px);
  padding: 2px 6px;
  border-radius: 6px;
  cursor: pointer;
  &:hover {
    background: var(--editorColor04);
  }
  &:has(input:checked) {
    background: var(--themeColor20);
  }
}
/* The row shows the choice; the radio stays for keyboard and screen readers. */
.preset input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}
.preset:has(input:focus-visible) {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: -2px;
}
.preset:has(input:checked) .preset-name {
  font-weight: 600;
}
.sample {
  width: 2.2em;
  min-width: 36px;
  line-height: 1.5;
  text-align: center;
}
.preset-name {
  flex: 1;
  min-width: 0;
}
.preset-values {
  color: var(--editorColor80);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.heading {
  font-size: 12px;
  font-weight: 600;
}
</style>
