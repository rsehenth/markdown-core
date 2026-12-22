<template>
  <div
    class="pref-category"
    :class="`pref-${category}`"
  >
    <header class="pref-page-header">
      <h4>{{ t(`preferences.categories.${category}`) }}</h4>
    </header>

    <theme-settings
      v-if="category === 'appearance'"
      embedded
    />
    <general-settings
      v-if="generalGroups[category]"
      :key="`general-${category}`"
      :groups="generalGroups[category]"
      embedded
    />
    <editor-settings
      v-if="editorGroups[category]"
      :key="`editor-${category}`"
      :groups="editorGroups[category]"
      embedded
    />

    <template v-if="category === 'editor'">
      <div
        class="editor-subtabs"
        role="tablist"
        :aria-label="t('preferences.categories.editor')"
      >
        <button
          v-for="tab in editorSubTabs"
          :key="tab.id"
          type="button"
          role="tab"
          class="subtab-btn"
          :class="{ active: activeSubTab === tab.id }"
          :aria-selected="activeSubTab === tab.id"
          @click="selectSubTab(tab.id)"
        >
          {{ t(tab.labelKey) }}
        </button>
      </div>

      <div
        role="tabpanel"
        class="editor-subpanel"
      >
        <editor-settings
          v-if="activeSubTab === 'editing'"
          key="editor-editing"
          :groups="['writing', 'code']"
          embedded
        >
          <template #before-misc>
            <spellchecker-settings embedded />
          </template>
        </editor-settings>

        <markdown-settings
          v-else-if="activeSubTab === 'markdown'"
          embedded
        />

        <template v-else-if="activeSubTab === 'files'">
          <general-settings
            key="general-files"
            :groups="['save', 'recovery']"
            embedded
          />
          <editor-settings
            key="editor-files"
            :groups="['files']"
            embedded
          />
        </template>

        <template v-else-if="activeSubTab === 'tools'">
          <image-settings embedded />
          <general-settings
            key="general-tools"
            :groups="['pandoc']"
            embedded
          />
        </template>
      </div>
    </template>

    <file-associations-settings v-else-if="category === 'fileAssociations'" />
    <updates-settings v-else-if="category === 'updates'" />
    <privacy-settings v-else-if="category === 'privacy'" />
    <about-settings v-else-if="category === 'about'" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  editorGroups,
  editorSubTabs,
  generalGroups,
  type EditorSubTabId,
  type PreferenceCategoryId
} from './categories'
import GeneralSettings from './general/index.vue'
import EditorSettings from './editor/index.vue'
import ThemeSettings from './theme/index.vue'
import SpellcheckerSettings from './spellchecker/index.vue'
import MarkdownSettings from './markdown/index.vue'
import ImageSettings from './image/index.vue'
import FileAssociationsSettings from './fileAssociations/index.vue'
import UpdatesSettings from './updates/index.vue'
import PrivacySettings from './privacy/index.vue'
import AboutSettings from './about/index.vue'

defineProps<{ category: PreferenceCategoryId }>()
const { t } = useI18n()
const route = useRoute()
const router = useRouter()

const activeSubTab = computed<EditorSubTabId>(() => {
  const sub = route.query.sub
  if (typeof sub === 'string' && editorSubTabs.some((tab) => tab.id === sub)) {
    return sub as EditorSubTabId
  }
  return 'editing'
})

const selectSubTab = (sub: EditorSubTabId): void => {
  void router.replace({ path: route.path, query: { ...route.query, sub } })
}
</script>

<style scoped>
.pref-page-header {
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--editorColor10);
}
.editor-subtabs {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin: 0 0 20px;
  border-bottom: 1px solid var(--editorColor10);
}
.subtab-btn {
  appearance: none;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--editorColor80);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  padding: 8px 12px 10px;
  cursor: pointer;
  margin-bottom: -1px;
  transition: color 140ms ease, border-color 140ms ease;
}
.subtab-btn:hover {
  color: var(--editorColor);
}
.subtab-btn.active {
  color: var(--mc-ui-accent, var(--themeColor));
  border-bottom-color: var(--mc-ui-accent, var(--themeColor));
}
.subtab-btn:focus-visible {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: -2px;
}
</style>
