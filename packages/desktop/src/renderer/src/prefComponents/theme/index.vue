<template>
  <div class="pref-theme">
    <h4 v-if="!embedded">
      {{ t('preferences.theme.title') }}
    </h4>
    <compound>
      <template #head>
        <h6 class="title">
          {{ t('preferences.theme.title') }}
        </h6>
      </template>
      <template #children>
        <bool
          id="setting-followSystemTheme"
          :description="preferenceLabel('followSystemTheme')"
          :notes="followSystemTheme ? t('preferences.theme.followSystemNote') : ''"
          :bool="followSystemTheme"
          :on-change="value => onSelectChange('followSystemTheme', value)"
        />
        <section id="setting-theme">
          <theme-choice
            v-if="!followSystemTheme"
            :description="linked ? preferenceLabel('theme') : t('preferences.theme.interfaceTheme')"
            :value="theme"
            @choose="openPicker('theme')"
          />
          <div
            v-else
            class="theme-mode-choices"
          >
            <theme-choice
              v-for="key in modeThemeKeys"
              :id="`setting-${key}`"
              :key="key"
              :description="preferenceLabel(key)"
              :value="key === 'lightModeTheme' ? lightModeTheme : darkModeTheme"
              @choose="openPicker(key)"
            />
          </div>
        </section>
        <bool
          id="setting-linkThemes"
          :description="t('preferences.theme.linkThemes')"
          :notes="!linked && followSystemTheme ? t('preferences.theme.independentNote') : ''"
          :bool="linked"
          :on-change="setLinked"
        />
        <div
          v-if="!linked"
          class="theme-mode-choices"
        >
          <theme-choice
            id="setting-documentTheme"
            :description="preferenceLabel('documentTheme')"
            :value="documentTheme || theme"
            @choose="openPicker('documentTheme')"
          />
          <theme-choice
            id="setting-codeTheme"
            code
            :description="preferenceLabel('codeTheme')"
            :value="codeTheme || documentTheme || theme"
            @choose="openPicker('codeTheme')"
          />
        </div>
        <div
          id="setting-accentColor"
          class="accent-row"
        >
          <label for="accent-color-input">{{ preferenceLabel('accentColor') }}</label>
          <input
            id="accent-color-input"
            type="color"
            :value="accentColor || '#0f766e'"
            @change="event => onSelectChange('accentColor', (event.target as HTMLInputElement).value)"
          >
          <el-button
            size="small"
            :disabled="!accentColor"
            @click="onSelectChange('accentColor', '')"
          >
            {{ t('preferences.theme.accentDefault') }}
          </el-button>
        </div>
        <p class="theme-hint">
          {{ t('preferences.theme.fontsHint') }}
        </p>
        <el-button
          class="restore-appearance"
          size="small"
          @click="restoreDefaults"
        >
          {{ t('preferences.theme.restoreDefaults') }}
        </el-button>
      </template>
    </compound>
    <details
      id="setting-customCss"
      class="custom-css"
    >
      <summary>{{ preferenceLabel('customCss') }}</summary>
      <textarea
        class="custom-css-input"
        rows="10"
        :aria-label="preferenceLabel('customCss')"
        :value="customCss"
        @change="event => onSelectChange('customCss', (event.target as HTMLTextAreaElement).value)"
      />
    </details>
    <el-dialog
      v-model="pickerOpen"
      class="theme-picker"
      :title="t('preferences.theme.chooseFor', { name: preferenceLabel(pickerTarget) })"
      width="min(800px, 90vw)"
      destroy-on-close
    >
      <div class="theme-picker-tools">
        <el-input
          v-model="query"
          :aria-label="t('preferences.theme.searchThemes')"
          :placeholder="t('preferences.theme.searchThemes')"
          clearable
        />
        <el-select
          v-if="!isModeTarget(pickerTarget)"
          v-model="filter"
          :show-arrow="false"
          popper-class="pref-dropdown"
          :aria-label="t('preferences.theme.filterLabel')"
        >
          <el-option
            v-for="option in filterOptions"
            :key="option"
            :value="option"
            :label="t(`preferences.theme.filter.${option}`)"
          />
        </el-select>
      </div>
      <p
        v-if="visibleThemes.length === 0"
        role="status"
      >
        {{ t('preferences.theme.noResults') }}
      </p>
      <div class="theme-picker-grid">
        <button
          v-for="item in visibleThemes"
          :key="item.name"
          type="button"
          class="theme-option"
          :class="{ active: selectedTheme === item.name }"
          :aria-label="themeLabel(item.name)"
          :aria-pressed="selectedTheme === item.name"
          @click="selectTheme(item.name)"
        >
          <theme-preview
            :name="item.name"
            :code="pickerTarget === 'codeTheme'"
          />
          <span>{{ themeLabel(item.name) }}</span>
        </button>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { APPEARANCE_DEFAULTS, isDarkCodeThemeId } from 'common/theme'
import { usePreferencesStore, type PreferencesState } from '@/store/preferences'
import { preferenceLabel } from '../registry'
import Bool from '../common/bool/index.vue'
import Compound from '../common/compound/index.vue'
import ThemeChoice from './choice.vue'
import ThemePreview from './preview.vue'
import { codeThemes, themes, themeLabel } from './config'

defineProps<{ embedded?: boolean }>()
const { t } = useI18n()
const store = usePreferencesStore()
const {
  theme,
  followSystemTheme,
  lightModeTheme,
  darkModeTheme,
  documentTheme,
  codeTheme,
  accentColor,
  customCss
} = storeToRefs(store)
const modeThemeKeys = ['lightModeTheme', 'darkModeTheme'] as const
const filterOptions = ['all', 'light', 'dark'] as const
type ThemeTarget = 'theme' | 'documentTheme' | 'codeTheme' | (typeof modeThemeKeys)[number]
const pickerTarget = ref<ThemeTarget>('theme')
const pickerOpen = ref(false)
const query = ref('')
const filter = ref<(typeof filterOptions)[number]>('all')
const linked = computed(() => !documentTheme.value && !codeTheme.value)
const isModeTarget = (target: ThemeTarget): boolean => target === 'lightModeTheme' || target === 'darkModeTheme'
const selectedTheme = computed(() => {
  const page = documentTheme.value || theme.value
  if (pickerTarget.value === 'documentTheme') return page
  if (pickerTarget.value === 'codeTheme') return codeTheme.value || page
  return store[pickerTarget.value]
})
const visibleThemes = computed(() => (pickerTarget.value === 'codeTheme' ? codeThemes : themes).filter(item => {
  const target = pickerTarget.value
  const mode = !isModeTarget(target) ? filter.value : target === 'lightModeTheme' ? 'light' : 'dark'
  const matchesMode = mode === 'all' || isDarkCodeThemeId(item.name) === (mode === 'dark')
  return matchesMode && themeLabel(item.name).toLocaleLowerCase().includes(query.value.trim().toLocaleLowerCase())
}))
const openPicker = (target: ThemeTarget): void => {
  pickerTarget.value = target
  query.value = ''
  filter.value = 'all'
  pickerOpen.value = true
}
const selectTheme = (name: string): void => {
  onSelectChange(pickerTarget.value, name)
  pickerOpen.value = false
}
const onSelectChange = (type: keyof PreferencesState, value: unknown): void => {
  store.SET_SINGLE_PREFERENCE({ type, value })
}
// Unlinking pins both layers to the current theme, so nothing changes visually until a pick.
const setLinked = (value: boolean): void => {
  onSelectChange('documentTheme', value ? '' : theme.value)
  onSelectChange('codeTheme', value ? '' : theme.value)
}
// Custom CSS and editor fonts are the user's own content, so they are left alone.
const restoreDefaults = (): void => {
  for (const [type, value] of Object.entries(APPEARANCE_DEFAULTS)) {
    onSelectChange(type as keyof PreferencesState, value)
  }
}
</script>

<style>
.custom-css {
  margin: 24px 0;
  color: var(--editorColor);
  font-size: 14px;
}
.custom-css summary { cursor: pointer; }
.custom-css-input {
  width: 100%;
  box-sizing: border-box;
  margin-top: 12px;
  padding: 10px;
  border: 1px solid var(--editorColor10);
  border-radius: 4px;
  background: transparent;
  color: var(--editorColor);
  resize: vertical;
  font-family: monospace;
}
.theme-picker {
  background: var(--floatBgColor);
  color: var(--editorColor);
  --el-text-color-primary: var(--editorColor);
  --el-text-color-regular: var(--editorColor);
  --el-bg-color: var(--floatBgColor);
  --el-fill-color-blank: var(--floatBgColor);
  --el-border-color: var(--floatBorderColor);
}
.theme-mode-choices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 24px;
  margin: 16px 0;
}
.theme-mode-choices > .pref-setting-row {
  grid-template-columns: minmax(0, 1fr);
  gap: 6px;
  margin: 0;
}
@container (max-width: 480px) {
  .theme-mode-choices { grid-template-columns: minmax(0, 1fr); }
}
.accent-row {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 16px 0;
  color: var(--editorColor);
  font-size: 14px;
}
.accent-row input {
  width: 40px;
  height: 28px;
  padding: 0;
  border: 1px solid var(--editorColor10);
  background: transparent;
  cursor: pointer;
}
.accent-row input:focus-visible {
  outline: 2px solid var(--sideBarTitleColor);
  outline-offset: 2px;
}
.theme-hint {
  margin: 8px 0 16px;
  color: var(--editorColor50);
  font-size: 12px;
}
.theme-picker .el-input__inner {
  background: transparent;
  border: none;
  color: var(--editorColor);
}
.theme-picker-tools {
  display: flex;
  gap: 12px;
  margin-bottom: 16px;
}
.theme-picker-tools .el-select { max-width: 180px; }
.theme-picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 12px;
  max-height: 55vh;
  overflow-y: auto;
  padding: 4px;
}
.theme-option {
  border: 1px solid var(--editorColor10);
  border-radius: 5px;
  background: transparent;
  color: var(--editorColor);
  font: inherit;
  text-align: left;
  padding: 0;
  cursor: pointer;
}
.theme-option > span:last-child { display: block; padding: 8px; }
.theme-option.active,
.theme-option:focus-visible,
.theme-option:hover {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: 1px;
}
</style>
