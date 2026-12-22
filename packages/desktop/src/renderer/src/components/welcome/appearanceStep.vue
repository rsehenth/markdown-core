<template>
  <div class="welcome-appearance">
    <h3>{{ t('welcome.appearance.title') }}</h3>
    <fieldset>
      <legend>{{ t('welcome.appearance.theme') }}</legend>
      <div class="choices">
        <label
          v-for="option of options"
          :key="option.value"
          class="choice"
          :data-appearance="option.value"
        >
          <input
            type="radio"
            name="welcome-appearance"
            class="choice-input"
            :value="option.value"
            :checked="appearance === option.value"
            @change="choose(option.value)"
          >
          <span class="choice-preview">
            <theme-preview
              v-for="name of option.previews"
              :key="name"
              :name="name"
            />
          </span>
          <span class="choice-label">{{ option.label }}</span>
        </label>
      </div>
    </fieldset>

    <label
      class="code-label"
      for="welcome-code-theme"
    >{{ preferenceLabel('codeTheme') }}</label>
    <el-select
      id="welcome-code-theme"
      :model-value="codeTheme"
      :aria-label="preferenceLabel('codeTheme')"
      :empty-values="[null, undefined]"
      @change="setCodeTheme"
    >
      <el-option
        value=""
        :label="t('welcome.appearance.codeLinked')"
      />
      <el-option
        v-for="item of codeThemes"
        :key="item.name"
        :value="item.name"
        :label="themeLabel(item.name)"
      />
    </el-select>
    <theme-preview
      class="code-sample"
      :name="codeTheme || theme"
      code
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { isDarkThemeId } from 'common/theme'
import { preferenceLabel } from '@/prefComponents/registry'
import { codeThemes, themeLabel } from '@/prefComponents/theme/config'
import ThemePreview from '@/prefComponents/theme/preview.vue'
import { usePreferencesStore } from '@/store/preferences'

type Appearance = 'light' | 'dark' | 'system'

const { t } = useI18n()
const preferencesStore = usePreferencesStore()
const { theme, followSystemTheme, lightModeTheme, darkModeTheme, codeTheme } =
  storeToRefs(preferencesStore)

const appearance = computed<Appearance>(() => {
  if (followSystemTheme.value) return 'system'
  return isDarkThemeId(theme.value) ? 'dark' : 'light'
})

const options = computed(() => [
  { value: 'light' as const, label: t('welcome.appearance.light'), previews: [lightModeTheme.value] },
  { value: 'dark' as const, label: t('welcome.appearance.dark'), previews: [darkModeTheme.value] },
  {
    value: 'system' as const,
    label: preferenceLabel('followSystemTheme'),
    previews: [lightModeTheme.value, darkModeTheme.value]
  }
])

const set = (type: 'theme' | 'followSystemTheme' | 'codeTheme', value: string | boolean): void =>
  preferencesStore.SET_SINGLE_PREFERENCE({ type, value })

const choose = (value: Appearance): void => {
  // Following the system must be off before an explicit theme, or it is overwritten.
  set('followSystemTheme', value === 'system')
  if (value !== 'system') set('theme', value === 'dark' ? darkModeTheme.value : lightModeTheme.value)
}

const setCodeTheme = (value: string): void => set('codeTheme', value)
</script>

<style scoped>
fieldset {
  margin: 0;
  padding: 0;
  border: 0;
}
legend,
.code-label {
  display: block;
  margin: 0 0 8px;
  padding: 0;
  font-weight: 600;
}
.choices {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}
.choice {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 6px;
  border: 2px solid var(--editorColor10);
  border-radius: 10px;
  cursor: pointer;
}
.choice:has(:checked) {
  border-color: var(--mc-ui-accent, var(--themeColor));
}
.choice:has(:focus-visible) {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: 2px;
}
.choice-input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.choice-preview {
  display: flex;
  flex: 1;
  overflow: hidden;
  border-radius: 5px;
  border: 1px solid var(--editorColor10);
}
.choice-preview > * {
  flex: 1;
  border-radius: 0;
  padding: 10px;
  white-space: nowrap;
  overflow: hidden;
}
.choice-label {
  text-align: center;
  font-weight: 500;
}
.code-label {
  margin-top: 20px;
}
.code-sample {
  margin-top: 8px;
}
</style>
