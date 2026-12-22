<template>
  <div class="welcome-editor">
    <h3>{{ t('welcome.editor.title') }}</h3>

    <fieldset
      v-for="group of groups"
      :key="group.title"
    >
      <legend>{{ group.title }}</legend>
      <div
        v-for="row of group.rows"
        :key="row.key"
        class="row"
        :data-preference="row.key"
      >
        <span class="row-text">
          {{ preferenceLabel(row.key) }}
          <small v-if="row.note">{{ row.note }}</small>
        </span>
        <el-switch
          :model-value="Boolean(preferencesStore[row.key])"
          :aria-label="preferenceLabel(row.key)"
          @change="(value: string | number | boolean) => set(row.key, value)"
        />
      </div>
    </fieldset>

    <fieldset>
      <legend>{{ preferenceLabel('defaultOpenMode') }}</legend>
      <el-radio-group
        :model-value="preferencesStore.defaultOpenMode"
        :aria-label="preferenceLabel('defaultOpenMode')"
        @change="(value: string | number | boolean | undefined) => set('defaultOpenMode', value)"
      >
        <el-radio value="edit">
          {{ t('toolbar.edit') }}
        </el-radio>
        <el-radio value="read">
          {{ t('toolbar.read') }}
        </el-radio>
      </el-radio-group>
    </fieldset>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { preferenceLabel } from '@/prefComponents/registry'
import { usePreferencesStore } from '@/store/preferences'

type SwitchKey =
  | 'codeBlockLineNumbers'
  | 'wrapCodeBlocks'
  | 'codeBlockLanguageDetection'
  | 'sourceCodeLineNumbers'
  | 'semanticHighlighting'
  | 'githubAlerts'

const { t } = useI18n()
const preferencesStore = usePreferencesStore()

const groups = computed<{ title: string; rows: { key: SwitchKey; note?: string }[] }[]>(() => [
  {
    title: t('welcome.editor.codeBlocks'),
    rows: [
      { key: 'codeBlockLineNumbers', note: t('welcome.editor.codeLinesNote') },
      { key: 'wrapCodeBlocks' },
      { key: 'codeBlockLanguageDetection' }
    ]
  },
  {
    title: t('welcome.editor.sourceMode'),
    rows: [{ key: 'sourceCodeLineNumbers', note: t('welcome.editor.sourceLinesNote') }]
  },
  {
    title: t('welcome.editor.reading'),
    rows: [{ key: 'semanticHighlighting' }, { key: 'githubAlerts' }]
  }
])

const set = (type: SwitchKey | 'defaultOpenMode', value: unknown): void =>
  preferencesStore.SET_SINGLE_PREFERENCE({ type, value } as never)
</script>

<style scoped>
fieldset {
  margin: 0 0 16px;
  padding: 0;
  border: 0;
}
legend {
  margin-bottom: 4px;
  padding: 0;
  font-weight: 600;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 7px 0;
  border-bottom: 1px solid var(--editorColor10);
}
.row-text small {
  display: block;
  font-size: 12px;
  color: var(--editorColor80);
}
</style>
