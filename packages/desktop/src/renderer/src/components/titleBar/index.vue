<template>
  <div>
    <div
      class="title-bar-editor-bg"
      :class="{ 'tabs-visible': showTabBar }"
    />
    <div
      class="title-bar"
      :class="[
        { active: active },
        { 'tabs-visible': showTabBar },
        { frameless: titleBarStyle === 'custom' },
        { isOsx: isOsx }
      ]"
    >
      <div class="left-toolbar">
        <button
          v-if="showCustomTitleBar"
          type="button"
          class="plain-button frameless-titlebar-menu title-no-drag"
          aria-haspopup="menu"
          :aria-label="t('titleBar.applicationMenu')"
          @click.stop="handleMenuClick"
        >
          <span class="text-center-vertical">&#9776;</span>
        </button>
        <app-toolbar group="start" />
      </div>
      <div
        class="title"
        @dblclick.stop="toggleMaxmizeOnMacOS"
      >
        <span v-if="!filename">Markdown Core</span>
        <span v-else>
          <span
            class="save-dot"
            :class="{ show: !isSaved }"
          />
          <span
            class="path"
            :title="pathname || undefined"
          >
            <template
              v-for="(path, index) of paths"
              :key="index"
            >
              <bdi
                class="segment"
                :class="{ root: index === 0 }"
              >{{ path }}</bdi>
              <el-icon
                class="path-arrow"
                :size="12"
              >
                <ArrowRight />
              </el-icon>
            </template>
            <span
              v-if="paths.length > 1"
              class="elided"
              aria-hidden="true"
            >… ›</span>
            <span
              class="filename"
              :class="{ isOsx: platform === 'darwin' }"
              @click="rename"
            >
              <bdi>{{ filename }}</bdi>
            </span>
            <span
              v-if="!pathname"
              class="unsaved-hint"
            >— {{ t('titleBar.unsavedDocument') }}</span>
          </span>
        </span>
      </div>
      <div class="right-toolbar">
        <app-toolbar group="end" />
      </div>
      <div
        v-if="titleBarStyle === 'custom' && !isFullScreen && !isOsx"
        class="right-toolbar window-controls"
        :class="[{ 'title-no-drag': titleBarStyle === 'custom' }]"
      >
        <icon-tooltip :content="t('titleBar.minimize')">
          <button
            type="button"
            class="plain-button frameless-titlebar-button frameless-titlebar-minimize"
            :aria-label="t('titleBar.minimize')"
            @click.stop="handleMinimizeClick"
          >
            <span>
              <svg
                width="10"
                height="10"
              >
                <path :d="windowIconMinimize" />
              </svg>
            </span>
          </button>
        </icon-tooltip>
        <icon-tooltip :content="maximizeLabel">
          <button
            type="button"
            class="plain-button frameless-titlebar-button frameless-titlebar-toggle"
            :aria-label="maximizeLabel"
            @click.stop="handleMaximizeClick"
          >
            <span>
              <svg
                width="10"
                height="10"
              >
                <path
                  v-show="!isMaximized"
                  :d="windowIconMaximize"
                />
                <path
                  v-show="isMaximized"
                  :d="windowIconRestore"
                />
              </svg>
            </span>
          </button>
        </icon-tooltip>
        <icon-tooltip
          :content="t('titleBar.close')"
          placement="bottom-end"
        >
          <button
            type="button"
            class="plain-button frameless-titlebar-button frameless-titlebar-close"
            :aria-label="t('titleBar.close')"
            @click.stop="handleCloseClick"
          >
            <span>
              <svg
                width="10"
                height="10"
              >
                <path :d="windowIconClose" />
              </svg>
            </span>
          </button>
        </icon-tooltip>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { usePreferencesStore } from '@/store/preferences.js'
import { useLayoutStore } from '@/store/layout.js'
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { storeToRefs } from 'pinia'
import { minimizePath, restorePath, maximizePath, closePath } from '../../assets/window-controls.js'
import { PATH_SEPARATOR } from '../../config'
import { isMac as isOsxPlatform } from '@/util'
import { pathBreadcrumb } from './pathBreadcrumb'
import { buildWindowTitle } from './windowTitle'
import { useEditorStore } from '@/store/editor'
import { useI18n } from 'vue-i18n'
import { ArrowRight } from '@element-plus/icons-vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import AppToolbar from './toolbar.vue'

interface ProjectInfo {
  name?: string
}

const props = defineProps<{
  project?: ProjectInfo | null
  filename?: string
  pathname?: string
  active?: boolean
  platform?: string
  isSaved?: boolean
}>()

const preferencesStore = usePreferencesStore()
const layoutStore = useLayoutStore()
const editorStore = useEditorStore()
const { t } = useI18n()

const isOsx = isOsxPlatform
const windowIconMinimize = minimizePath
const windowIconRestore = restorePath
const windowIconMaximize = maximizePath
const windowIconClose = closePath

const isFullScreen = ref(false)
const isMaximized = ref(false)

onMounted(async () => {
  try {
    const [fs, max] = await Promise.all([
      window.electron.windowControl.isFullScreen(),
      window.electron.windowControl.isMaximized()
    ])
    isFullScreen.value = !!fs
    isMaximized.value = !!max
  } catch {
    // Window state is best-effort; keep the previous values if the query fails.
  }
})

const { titleBarStyle } = storeToRefs(preferencesStore)
const { showTabBar } = storeToRefs(layoutStore)

const paths = computed(() => pathBreadcrumb(props.pathname ?? '', PATH_SEPARATOR))

const showCustomTitleBar = computed(() => {
  return titleBarStyle.value === 'custom' && !isOsx
})

const maximizeLabel = computed(() =>
  isMaximized.value ? t('titleBar.restore') : t('titleBar.maximize')
)

watch(
  () => [props.filename, props.project?.name] as const,
  ([filename, projectName]) => {
    document.title = buildWindowTitle(filename, projectName ?? '', isOsx)
  },
  { immediate: true }
)

const handleCloseClick = () => {
  window.electron.windowControl.close()
}

const handleMaximizeClick = async () => {
  if (isFullScreen.value) {
    window.electron.windowControl.setFullScreen(false)
    return
  }
  if (isMaximized.value) window.electron.windowControl.unmaximize()
  else window.electron.windowControl.maximize()
}

const toggleMaxmizeOnMacOS = () => {
  if (isOsx) {
    handleMaximizeClick()
  }
}

const handleMinimizeClick = () => {
  window.electron.windowControl.minimize()
}

const handleMenuClick = () => {
  window.electron.windowControl.popupApplicationMenu({ x: 23, y: 20 })
}

const rename = () => {
  if (props.platform === 'darwin') {
    editorStore.RESPONSE_FOR_RENAME()
  }
}

const onMaximize = () => {
  isMaximized.value = true
}
const onUnmaximize = () => {
  isMaximized.value = false
}
const onEnterFullScreen = () => {
  isFullScreen.value = true
}
const onLeaveFullScreen = () => {
  isFullScreen.value = false
}

const offMaximize = window.electron.ipcRenderer.on('mt::window-maximize', onMaximize)
const offUnmaximize = window.electron.ipcRenderer.on('mt::window-unmaximize', onUnmaximize)
const offEnterFullScreen = window.electron.ipcRenderer.on(
  'mt::window-enter-full-screen',
  onEnterFullScreen
)
const offLeaveFullScreen = window.electron.ipcRenderer.on(
  'mt::window-leave-full-screen',
  onLeaveFullScreen
)

onBeforeUnmount(() => {
  offMaximize()
  offUnmaximize()
  offEnterFullScreen()
  offLeaveFullScreen()
})
</script>

<style scoped>
.title-bar-editor-bg {
  height: var(--titleBarHeight);
  background: var(--editorBgColor);
  position: relative;
  left: 0;
  top: 0;
  right: 0;
}
.title-bar {
  -webkit-app-region: drag;
  user-select: none;
  background: transparent;
  height: var(--titleBarHeight);
  box-sizing: border-box;
  color: var(--editorColor50);
  position: fixed;
  left: 0;
  top: 0;
  right: 0;
  z-index: 2;
  transition: color 0.4s ease-in-out;
  cursor: default;
}
.active {
  color: var(--editorColor);
}
img {
  height: 90%;
  margin-top: 1px;
  vertical-align: top;
}
.title-bar {
  display: flex;
  align-items: center;
}
.title {
  flex: 1;
  min-width: 0;
  padding: 0 var(--mc-space-2);
  height: 100%;
  line-height: var(--titleBarHeight);
  font-size: 13px;
  text-align: center;
  transition: color 0.25s ease-in-out;
  & .filename {
    transition: color 0.25s ease-in-out;
  }
  &::after {
    content: '';
    position: absolute;
    top: 0;
    left: 0;
    height: 1px;
    width: 100%;
    z-index: 1;
    -webkit-app-region: no-drag;
  }
}
div.title > span {
  display: flex;
  align-items: baseline;
  justify-content: center;
}

/* Narrow windows squeeze the middle directories first; the root and the
   filename stay readable (GH#339) and the tooltip carries the full path. */
div.title > span > .path {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  overflow: hidden;
  white-space: nowrap;
  min-width: 0;
  /* A drag region swallows hover, so the tooltip needs the text itself to opt out. */
  -webkit-app-region: no-drag;
}
.path > .segment,
.path > .filename {
  overflow: hidden;
  text-overflow: ellipsis;
  unicode-bidi: isolate;
}
.path > .segment {
  flex: 0 1000 auto;
  min-width: 1.5em;
}
.path > .segment.root {
  flex-shrink: 0;
  max-width: 30%;
}
.path > .filename {
  flex: 0 1 auto;
  min-width: 4em;
}
.path > .path-arrow,
.path > .unsaved-hint {
  flex-shrink: 0;
}
.unsaved-hint {
  color: var(--editorColor50);
}
.path > .elided {
  display: none;
  flex-shrink: 0;
}
@media (max-width: 760px) {
  .path > .segment:not(.root),
  .path > .segment:not(.root) + .path-arrow {
    display: none;
  }
  .path > .elided {
    display: inline;
  }
  /* The status bar says the same, and the name needs the room. */
  .path > .unsaved-hint {
    display: none;
  }
  /* A percentage of this little room would cut the drive letter itself. */
  .path > .segment.root {
    max-width: 8em;
  }
  div.title span .path {
    gap: 2px;
  }
}

.title-bar .title .filename.isOsx:hover {
  color: var(--mc-ui-accent, var(--themeColor));
}

.active .save-dot {
  flex: none;
  margin-right: 0.25rem;
  width: 8px;
  height: 8px;
  display: inline-block;
  border-radius: 50%;
  background: var(--mc-ui-accent, var(--themeColor));
  visibility: hidden;
}
.active .save-dot.show {
  visibility: visible;
}
.title:hover {
  color: var(--sideBarTitleColor);
}

.left-toolbar,
.right-toolbar {
  display: flex;
  align-items: center;
  gap: var(--mc-space-1);
  height: 100%;
  flex-shrink: 0;
  padding: 0 var(--mc-space-2);
}
.isOsx .left-toolbar {
  padding-left: 80px;
}

.title-no-drag {
  -webkit-app-region: no-drag;
}
.frameless-titlebar-button {
  position: relative;
  display: block;
  width: 46px;
  height: var(--titleBarHeight);
}
.window-controls {
  display: flex;
  flex-shrink: 0;
  width: 138px;
  height: 100%;
}
.frameless-titlebar-button > span {
  position: absolute;
  display: inline-flex;
  top: 50%;
  left: 50%;
  transform: translateX(-50%) translateY(-50%);
}
.frameless-titlebar-menu {
  color: var(--sideBarColor);
}
.frameless-titlebar-close:hover {
  background-color: rgb(228, 79, 79);
}
.frameless-titlebar-minimize:hover,
.frameless-titlebar-toggle:hover {
  background-color: rgba(0, 0, 0, 0.1);
}
.frameless-titlebar-button svg {
  fill: #000000;
}
.frameless-titlebar-close:hover svg {
  fill: #ffffff;
}

.text-center-vertical {
  display: inline-block;
  vertical-align: middle;
  line-height: normal;
}
</style>
