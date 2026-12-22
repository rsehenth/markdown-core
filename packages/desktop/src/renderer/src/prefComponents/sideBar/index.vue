<template>
  <nav
    class="pref-sidebar"
    :aria-label="t('preferences.title')"
  >
    <h3 class="title">
      {{ t('preferences.title') }}
    </h3>
    <section class="search-wrapper">
      <el-autocomplete
        v-model="state"
        :show-arrow="false"
        clearable
        value-key="preference"
        :debounce="0"
        popper-class="pref-dropdown pref-autocomplete"
        :fetch-suggestions="querySearch"
        :placeholder="t('preferences.search.placeholder')"
        :trigger-on-focus="false"
        :aria-label="t('preferences.search.placeholder')"
        @select="handleSelect"
      >
        <template #prefix>
          <Search
            width="15"
            height="15"
          />
        </template>
        <template #default="{ item }">
          <div class="name">
            {{ item.category }}<span v-if="item.accelerator"> · {{ item.accelerator }}</span>
          </div>
          <span class="addr">{{ item.preference }}</span>
        </template>
      </el-autocomplete>
    </section>
    <section class="category">
      <button
        v-for="c of getCategory()"
        :key="c.name"
        type="button"
        class="item"
        :class="{ active: c.label === currentCategory }"
        :aria-current="c.label === currentCategory ? 'page' : undefined"
        @click="handleCategoryItemClick(c)"
      >
        <component
          :is="c.icon"
          aria-hidden="true"
        />
        <span>{{ c.name }}</span>
      </button>
    </section>
  </nav>
</template>

<script setup lang="ts">
import { getCategory, getTranslatedSearchContent, matchesSearch, type SearchEntry } from './config'
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { Search } from '@element-plus/icons-vue'
import { useI18n } from 'vue-i18n'
import { useKeybindingsStore } from '@/store/keybindings'
import { getKeybindingSearchContent } from './keybindingSearch'
import { openSetting } from '../settingLocation'
import '../common/dropdownAppearance.css'

const { t } = useI18n()
const router = useRouter()
const route = useRoute()
const currentCategory = computed(() => String(route.name || 'general'))
const state = ref('')
const keybindings = useKeybindingsStore()
const entries = computed(() => [...getTranslatedSearchContent(), ...getKeybindingSearchContent(keybindings.commands)])

const querySearch = (query: string, callback: (results: SearchEntry[]) => void): void => {
  callback(entries.value.filter(entry => matchesSearch(entry, query)))
}
const handleSelect = (item: SearchEntry | undefined): void => {
  if (item) void openSetting(router, item.routeCategory, item.key)
}
const handleCategoryItemClick = (item: { path: string }): void => {
  void router.push({ path: item.path })
}
const onIpcCategoryChange = (_event: unknown, category: unknown): void => {
  if (typeof category !== 'string') return
  const target = getCategory().find(item => item.label === category)
  if (target) void router.push({ path: target.path })
  else if (category === 'files' || category === 'markdown' || category === 'images') {
    void router.push({ path: `/preference/${category}` })
  }
}
onMounted(() => {
  void keybindings.ensureLoaded()
  window.electron.ipcRenderer.on('settings::change-tab', onIpcCategoryChange)
})
onUnmounted(() => {
  window.electron.ipcRenderer.removeAllListeners('settings::change-tab')
})
</script>

<style>
.pref-sidebar {
  -webkit-app-region: drag;
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  background: var(--sideBarBgColor);
  border-right: 1px solid var(--editorColor10);
  width: var(--prefSideBarWidth);
  height: 100vh;
  padding: 20px 12px 16px;
  box-sizing: border-box;
  & h3.title {
    margin: 0 0 14px;
    padding: 0 8px;
    font-size: 16px;
    font-weight: 600;
    text-align: left;
    color: var(--sideBarTitleColor, var(--sideBarColor));
  }
}
.search-wrapper {
  -webkit-app-region: no-drag;
  margin-bottom: 14px;
}
.pref-sidebar .el-autocomplete {
  width: 100%;

  & .el-input__wrapper {
    background: var(--editorBgColor);
    border-radius: 6px;
    box-shadow: 0 0 0 1px var(--editorColor10) inset;
  }

  & .el-input__inner {
    border: none;
    background: transparent;
    color: var(--editorColor);
  }
}
.pref-autocomplete {
  & li {
    line-height: normal;
    padding: 8px 10px;

    & .name {
      text-overflow: ellipsis;
      overflow: hidden;
      font-weight: 600;
      font-size: 12px;
      color: var(--editorColor80);
    }
    & .addr {
      font-size: 13px;
      color: var(--editorColor);
    }
  }
}
.category {
  -webkit-app-region: no-drag;
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-y: auto;
  & .item {
    border: 0;
    border-radius: 6px;
    background: transparent;
    text-align: left;
    font-family: inherit;
    width: 100%;
    min-height: 36px;
    padding: 7px 10px;
    font-size: 13px;
    font-weight: 500;
    color: var(--sideBarColor);
    box-sizing: border-box;
    display: flex;
    flex-direction: row;
    align-items: center;
    cursor: pointer;
    user-select: none;
    transition: background-color 120ms ease, color 120ms ease;
    & > svg {
      width: 16px;
      height: 16px;
      flex-shrink: 0;
      color: var(--sideBarColor);
      margin-right: 10px;
    }
    &:hover {
      background: var(--sideBarItemHoverBgColor);
    }
    &:focus-visible {
      outline: 2px solid var(--mc-ui-accent, var(--themeColor));
      outline-offset: -2px;
    }
    &.active {
      background: var(--sideBarItemHoverBgColor);
      color: var(--sideBarTitleColor, var(--editorColor));
      font-weight: 600;
    }
    &.active > svg {
      color: var(--mc-ui-accent, var(--sideBarTitleColor));
    }
  }
}

@media (max-width: 720px) {
  .pref-sidebar {
    width: 100%;
    height: auto;
    border-right: none;
    border-bottom: 1px solid var(--editorColor10);
    padding: 12px 14px 8px;
  }
  .pref-sidebar h3.title {
    margin-bottom: 10px;
    padding-right: 40px;
  }
  .search-wrapper {
    margin-bottom: 10px;
  }
  .category {
    flex-direction: row;
    flex-wrap: nowrap;
    overflow-x: auto;
    overflow-y: hidden;
    padding-bottom: 4px;
    gap: 4px;
  }
  .category .item {
    width: auto;
    white-space: nowrap;
    flex-shrink: 0;
  }
}
@media (prefers-reduced-motion: reduce) {
  .category .item {
    transition: none;
  }
}
</style>
