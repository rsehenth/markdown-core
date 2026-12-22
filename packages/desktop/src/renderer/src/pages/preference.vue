<template>
  <div
    class="pref-container"
    :class="{ 'is-mac': isMac }"
  >
    <title-bar v-if="showCustomTitleBar" />
    <side-bar />
    <div
      class="pref-content"
      :class="{ frameless: titleBarStyle === 'custom' || isMac }"
    >
      <div
        v-if="!showCustomTitleBar"
        class="title-bar"
      />
      <div class="pref-setting">
        <div class="pref-setting-inner">
          <router-view />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, watch, onMounted, nextTick } from 'vue'
import { usePreferencesStore } from '@/store/preferences'
import { storeToRefs } from 'pinia'
import TitleBar from '@/prefComponents/common/titlebar.vue'
import SideBar from '@/prefComponents/sideBar/index.vue'
import { addThemeStyle } from '@/util/theme'
import { useSettingLocation } from '@/prefComponents/settingLocation'
import { DEFAULT_STYLE } from '@/config'
import { isMac } from '@/util'

useSettingLocation()
const preferencesStore = usePreferencesStore()

const { theme, documentTheme, codeTheme, accentColor, titleBarStyle } =
  storeToRefs(preferencesStore)

const showCustomTitleBar = computed(() => !isMac && titleBarStyle.value === 'custom')

watch([theme, documentTheme, codeTheme, accentColor], () => {
  addThemeStyle(theme.value, {
    documentTheme: documentTheme.value,
    codeTheme: codeTheme.value,
    accentColor: accentColor.value
  })
})

onMounted(() => {
  nextTick(() => {
    const state = window.marktext?.initialState ?? DEFAULT_STYLE
    addThemeStyle(state.theme ?? DEFAULT_STYLE.theme)

    preferencesStore.ASK_FOR_USER_PREFERENCE()
  })
})
</script>

<style>
.pref-container {
  --prefSideBarWidth: 240px;

  width: 100vw;
  height: 100vh;
  max-width: 100vw;
  max-height: 100vh;
  position: fixed;
  top: 0;
  left: 0;
  display: flex;
  background: var(--editorBgColor);
  color: var(--editorColor);

  &.is-mac .pref-sidebar {
    padding-top: var(--titleBarHeight);
  }

  & h1,
  & h2,
  & h3,
  & h4,
  & h5,
  & h6 {
    color: var(--editorColor);
    font-weight: 600;
    line-height: 1.35;
  }

  & h4 {
    margin: 0;
    font-size: 20px;
    letter-spacing: -0.01em;
  }

  & h5 {
    font-size: 14px;
  }

  & h6 {
    font-size: 14px;
  }

  & .notes {
    display: block;
    margin: 6px 0 0;
    font-size: 12px;
    line-height: 1.5;
    color: var(--editorColor80);
    /* A Windows path is one unbreakable token, so without this it widens `.pref-content`. */
    overflow-wrap: anywhere;
  }

  & .pref-content {
    position: relative;
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    & .title-bar {
      width: 100%;
      height: var(--titleBarHeight);
      position: fixed;
      top: 0;
      right: 0;
      -webkit-app-region: drag;
    }
    & .pref-setting {
      container-type: inline-size;
      flex: 1;
      height: calc(100vh - var(--titleBarHeight));
      padding: 24px 32px 48px;
      overflow-y: auto;
      overflow-x: hidden;
      box-sizing: border-box;
    }
    & .pref-setting-inner {
      max-width: 760px;
      margin: 0 auto;
    }
    & span,
    & div,
    & h1,
    & h2,
    & h3,
    & h4,
    & h5,
    & h6 {
      user-select: none;
    }
  }
  & .pref-content.frameless .pref-setting {
    /* Move the scrollbar below the titlebar */
    margin-top: var(--titleBarHeight);
    padding-top: 12px;
  }
}

@media (max-width: 720px) {
  .pref-container {
    --prefSideBarWidth: 0px;
    flex-direction: column;
  }
  .pref-container .pref-content {
    flex: 1;
    min-height: 0;
    width: 100%;
  }
  .pref-container .pref-content .pref-setting {
    height: auto;
    padding: 16px 18px 36px;
  }
  .pref-container .pref-content.frameless .pref-setting {
    margin-top: 0;
  }
}
</style>

<style>
.is-search-target {
  animation: preference-location 1.8s ease-out;
  outline-offset: 5px;
}
@keyframes preference-location {
  from { outline: 2px solid var(--mc-ui-accent, var(--themeColor)); }
  to { outline: 2px solid transparent; }
}
@media (prefers-reduced-motion: reduce) {
  .is-search-target { animation-duration: 0.1s; }
}
</style>
