<template>
  <section
    v-if="documents.length"
    class="recent-documents"
  >
    <button
      type="button"
      class="plain-button recent-heading"
      :aria-expanded="!collapsed"
      @click="toggle"
    >
      <el-icon
        class="chevron"
        :class="{ open: !collapsed }"
        :size="12"
      >
        <ArrowRight />
      </el-icon>
      {{ t('sideBar.recent') }}
    </button>
    <ul
      v-show="!collapsed"
      class="recent-list"
    >
      <li
        v-for="document of documents"
        :key="document.pathname"
      >
        <button
          type="button"
          class="plain-button recent-item"
          :class="{ active: currentFile?.pathname === document.pathname }"
          :aria-current="currentFile?.pathname === document.pathname ? 'true' : undefined"
          :title="document.pathname"
          @click="open(document.pathname)"
        >
          <file-icon :name="basename(document.pathname)" />
          <span class="text-overflow">{{ basename(document.pathname) }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { ArrowRight } from '@element-plus/icons-vue'
import FileIcon from './icon.vue'
import { useEditorStore } from '@/store/editor'
import type { RecentDocument } from '@shared/types/ipc'

const STORAGE_KEY = 'sidebar-recent-collapsed'
const LIMIT = 8

const { t } = useI18n()
const { currentFile } = storeToRefs(useEditorStore())
const documents = ref<RecentDocument[]>([])
const collapsed = ref(localStorage.getItem(STORAGE_KEY) === 'true')

const basename = (pathname: string): string => window.path.basename(pathname)

const toggle = (): void => {
  collapsed.value = !collapsed.value
  localStorage.setItem(STORAGE_KEY, String(collapsed.value))
}

const open = (pathname: string): void => {
  window.electron.ipcRenderer.send('mt::open-file', pathname, {})
}

const refresh = async (): Promise<void> => {
  try {
    const all = await window.electron.ipcRenderer.invoke('mt::get-recently-used-documents')
    documents.value = all.filter((document) => !document.isDirectory).slice(0, LIMIT)
  } catch (error) {
    // Keep the previous list: a failed refresh must not look like an empty history.
    console.error(error)
  }
}

// The main process records a file after the tab opens, so read the list a moment later.
let timer: ReturnType<typeof setTimeout> | undefined
watch(
  () => currentFile.value?.pathname,
  () => {
    clearTimeout(timer)
    timer = setTimeout(refresh, 300)
  }
)
onMounted(refresh)
onBeforeUnmount(() => clearTimeout(timer))
</script>

<style scoped>
.recent-documents {
  flex-shrink: 0;
  border-top: 1px solid var(--editorColor10);
  padding: var(--mc-space-1) var(--mc-space-2);
  -webkit-app-region: no-drag;
}
.recent-heading,
.recent-item {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 6px;
  width: 100%;
  border-radius: var(--mc-radius);
  text-align: left;
  color: var(--sideBarColor);
}
.recent-heading {
  height: 26px;
  font-size: 12px;
  font-weight: 600;
  color: var(--sideBarTitleColor);
}
.chevron {
  transition: transform var(--mc-transition);
}
.chevron.open {
  transform: rotate(90deg);
}
.recent-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 224px;
  overflow: auto;
}
.recent-item {
  height: 28px;
  padding: 0 6px 0 18px;
  font-size: 13px;
}
.recent-item:hover {
  background: var(--sideBarItemHoverBgColor);
}
.recent-item.active {
  background: var(--themeColor10);
  color: var(--sideBarTitleColor);
  box-shadow: inset 2px 0 0 var(--mc-ui-accent, var(--themeColor));
}
</style>
