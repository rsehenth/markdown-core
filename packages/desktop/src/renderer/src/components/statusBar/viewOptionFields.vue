<template>
  <div class="view-option-fields">
    <reading-preset-picker />

    <!-- Not <label> wrappers: a click on an option would reach the label and reopen its select. -->
    <template v-if="extended">
      <template v-if="formatted">
        <div class="field">
          <span>{{ preferenceLabel('editorFontFamily') }}</span>
          <el-select
            data-option="editorFontFamily"
            size="small"
            filterable
            :teleported="false"
            :model-value="firstFamily(editorFontFamily)"
            :aria-label="preferenceLabel('editorFontFamily')"
            @change="(font: string) => selectFont('editorFontFamily', editorFontFamily, font)"
          >
            <el-option
              v-for="font of textFonts"
              :key="font"
              :label="font"
              :value="font"
            />
          </el-select>
        </div>
        <div class="field">
          <span>{{ preferenceLabel('fontSize') }}</span>
          <el-input-number
            data-option="fontSize"
            size="small"
            :model-value="fontSize"
            :min="12"
            :max="32"
            :aria-label="preferenceLabel('fontSize')"
            @change="(value?: number) => value !== undefined && set('fontSize', value)"
          />
        </div>
        <div class="field">
          <span>{{ t('readingPreset.paragraphSpacing') }}</span>
          <el-input-number
            data-option="paragraphSpacing"
            size="small"
            :model-value="paragraphSpacing"
            :min="0"
            :max="2"
            :step="0.1"
            :precision="1"
            :aria-label="t('readingPreset.paragraphSpacing')"
            @change="(value?: number) => value !== undefined && set('paragraphSpacing', value)"
          />
        </div>
        <div class="field">
          <span>{{ t('readingPreset.pageMargin') }}</span>
          <el-input-number
            data-option="pageMargin"
            size="small"
            :model-value="pageMargin"
            :min="24"
            :max="120"
            :step="4"
            :aria-label="t('readingPreset.pageMargin')"
            @change="(value?: number) => value !== undefined && set('pageMargin', value)"
          />
        </div>
      </template>
      <div class="field">
        <span>{{ preferenceLabel('codeFontSize') }}</span>
        <el-input-number
          data-option="codeFontSize"
          size="small"
          :model-value="codeFontSize"
          :min="12"
          :max="28"
          :aria-label="preferenceLabel('codeFontSize')"
          @change="(value?: number) => value !== undefined && set('codeFontSize', value)"
        />
      </div>
      <div class="field">
        <span>{{ preferenceLabel('documentLayout') }}</span>
        <el-select
          data-option="documentLayout"
          size="small"
          :teleported="false"
          :model-value="documentLayout"
          :aria-label="preferenceLabel('documentLayout')"
          @change="(value: string) => set('documentLayout', value)"
        >
          <el-option
            v-for="layout of layoutOptions"
            :key="layout.value"
            :label="layout.label"
            :value="layout.value"
          />
        </el-select>
      </div>
      <text-box
        v-if="documentLayout === 'document'"
        data-option="editorLineWidth"
        wide
        :description="preferenceLabel('editorLineWidth')"
        :input="editorLineWidth"
        default-value="800px / 80ch / 60%"
        :regex-validator="/^(?:$|[0-9]+(?:ch|px|%)$)/"
        :error-message="t('preferences.editor.textEditor.maxWidthInvalid')"
        :on-change="(value: string) => set('editorLineWidth', value)"
      />
      <p
        v-else
        class="field-note"
      >
        {{ t('formatPanel.widthOverridden') }}
      </p>
      <el-checkbox
        v-if="formatted"
        data-option="wrapCodeBlocks"
        :model-value="wrapCodeBlocks"
        :label="preferenceLabel('wrapCodeBlocks')"
        @change="(value: unknown) => set('wrapCodeBlocks', value)"
      />
    </template>

    <el-checkbox
      data-option="lineGuides"
      :model-value="lineGuides"
      :label="preferenceLabel('lineGuides')"
      @change="(value: unknown) => set('lineGuides', value)"
    />
    <div class="field">
      <span>{{ preferenceLabel('lineHeight') }}</span>
      <el-input-number
        data-option="lineHeight"
        size="small"
        :model-value="lineHeight"
        :min="1.2"
        :max="2"
        :step="0.1"
        :precision="1"
        :aria-label="preferenceLabel('lineHeight')"
        @change="(value?: number) => value !== undefined && set('lineHeight', value)"
      />
    </div>
    <div class="field">
      <span>{{ preferenceLabel('codeFontFamily') }}</span>
      <el-select
        data-option="codeFontFamily"
        size="small"
        filterable
        :teleported="false"
        :model-value="firstFamily(codeFontFamily)"
        :aria-label="preferenceLabel('codeFontFamily')"
        @change="(font: string) => selectFont('codeFontFamily', codeFontFamily, font)"
      >
        <el-option
          v-for="font of fonts"
          :key="font"
          :label="font"
          :value="font"
        />
      </el-select>
    </div>

    <div
      class="group"
      role="group"
      :aria-label="t('statusBar.viewOptionsSource')"
    >
      <div class="heading">
        {{ t('statusBar.viewOptionsSource') }}
      </div>
      <el-checkbox
        v-for="option of sourceOptions"
        :key="option.key"
        :data-option="option.key"
        :model-value="option.value"
        :label="t(option.label)"
        @change="(value: unknown) => set(option.key, value)"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
/** Appearance preferences shared by the status bar popover and the formatting panel. */
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { usePreferencesStore } from '@/store/preferences'
import { preferenceLabel } from '@/prefComponents/registry'
import { getDocumentLayoutOptions } from '@/prefComponents/editor/config'
import TextBox from '@/prefComponents/common/textBox/index.vue'
import { withBundledFonts } from '@/prefComponents/common/fontTextBox/bundledFonts'
import {
  parseFontFamilies,
  serializeFontFamilies
} from '@/prefComponents/common/fontTextBox/fontFamilies'
import ReadingPresetPicker from '@/components/readingPresetPicker/index.vue'

defineProps<{
  // Adds the controls the panel offers on top of the popover ones.
  extended?: boolean
  // The formatted view is showing, so the text font settings apply.
  formatted?: boolean
}>()

const { t } = useI18n()
const preferencesStore = usePreferencesStore()
const {
  lineGuides,
  lineHeight,
  editorFontFamily,
  fontSize,
  codeFontFamily,
  codeFontSize,
  documentLayout,
  editorLineWidth,
  wrapCodeBlocks,
  sourceCodeLineNumbers,
  sourceCodeLineWrapping,
  highlightActiveLine,
  paragraphSpacing,
  pageMargin
} = storeToRefs(preferencesStore)

const fonts = ref<string[]>([])
const textFonts = ref<string[]>([])
// Focus hides the panel that hosts this list; the status bar still offers it.
const layoutOptions = computed(() =>
  getDocumentLayoutOptions().filter(({ value }) => value !== 'focus')
)
const firstFamily = (value: string): string => parseFontFamilies(value)[0] ?? ''
const sourceOptions = computed(
  () =>
    [
      { key: 'sourceCodeLineNumbers', label: 'statusBar.viewLineNumbers', value: sourceCodeLineNumbers.value },
      { key: 'sourceCodeLineWrapping', label: 'statusBar.viewWrap', value: sourceCodeLineWrapping.value },
      { key: 'highlightActiveLine', label: 'statusBar.viewActiveLine', value: highlightActiveLine.value }
    ] as const
)

const set = (type: string, value: unknown): void => {
  preferencesStore.SET_SINGLE_PREFERENCE({ type, value })
}

// Replaces only the first family: the user's fallbacks stay as set in Preferences.
const selectFont = (type: string, current: string, font: string): void => {
  const rest = parseFontFamilies(current)
    .slice(1)
    .filter((family) => family !== font)
  set(type, serializeFontFamilies([font, ...rest]))
}

const loadFonts = async (): Promise<void> => {
  if (fonts.value.length) return
  const system = ((await window.fonts.list()) ?? []).map((font) => font.replace(/"/g, '').trim())
  fonts.value = withBundledFonts(system, true)
  textFonts.value = withBundledFonts(system)
}

defineExpose({ loadFonts })
</script>

<style scoped>
.view-option-fields,
.group {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: var(--mc-space-2, 8px);
}
.view-option-fields :deep(.el-checkbox) {
  --el-checkbox-text-color: var(--editorColor);
  --el-checkbox-checked-text-color: var(--editorColor);
  --el-checkbox-bg-color: transparent;
  --el-checkbox-input-border: 1px solid var(--editorColor30);
  --el-checkbox-checked-bg-color: var(--mc-ui-accent, var(--themeColor));
  --el-checkbox-checked-input-border-color: var(--mc-ui-accent, var(--themeColor));
  --el-checkbox-input-border-color-hover: var(--mc-ui-accent, var(--themeColor));
  height: auto;
  margin-right: 0;
  white-space: normal;
}
.field-note {
  margin: 0;
  line-height: 1.45;
  color: var(--editorColor80);
}
.field {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--mc-space-3);
}
.field .el-select {
  width: 160px;
}
.field :deep(.el-input-number),
.field :deep(.el-select) {
  --el-fill-color-blank: transparent;
  --el-fill-color-light: var(--editorColor04);
  --el-border-color: var(--editorColor10);
  --el-border-color-hover: var(--editorColor50);
  --el-text-color-regular: var(--editorColor);
  --el-text-color-placeholder: var(--editorColor50);
  --el-color-primary: var(--mc-ui-accent, var(--themeColor));
  --el-bg-color-overlay: var(--floatBgColor);
  --el-border-color-light: var(--floatBorderColor);
}
.group {
  margin-top: var(--mc-space-2, 8px);
  padding-top: var(--mc-space-3);
  border-top: 1px solid var(--editorColor10);
}
.heading {
  font-size: 12px;
  font-weight: 600;
}
</style>
