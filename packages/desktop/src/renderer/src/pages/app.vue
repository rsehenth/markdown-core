<template>
  <div class="editor-container">
    <side-bar v-if="init" />

    <div class="editor-middle">
      <title-bar
        :project="projectTree"
        :pathname="pathname"
        :filename="filename"
        :active="windowActive"
        :platform="platform"
        :is-saved="isSaved"
      />

      <div
        v-if="!init"
        class="editor-placeholder"
      />
      <recent v-if="!hasCurrentFile && init" />
      <editor-with-tabs
        v-if="hasCurrentFile && init"
        :markdown="markdown"
        :cursor="cursor"
        :muya-index-cursor="muyaIndexCursor"
        :source-code="sourceCode && !currentFile?.readOnly"
        :current-file-path="currentFile?.pathname || currentFile?.filename || ''"
        :current-file-read-only="!!currentFile?.readOnly"
        :show-tab-bar="showTabBar"
        :text-direction="textDirection"
        :platform="platform"
      />
      <!-- Unmounted, not hidden: its popovers would outlive a hidden trigger. -->
      <status-bar v-if="hasCurrentFile && init && !immersive" />
      <path-bar v-if="hasCurrentFile && init && !immersive" />
      <focus-bar v-if="immersive && hasCurrentFile && init" />
      <command-palette />
      <about-dialog />
      <welcome-board
        v-if="welcomeOpen && welcomeOffer"
        :offer="welcomeOffer"
        @closed="welcomeOpen = false"
      />
      <export-setting-dialog />
      <rename />
      <import-modal />
    </div>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  watch,
  onMounted,
  onUnmounted,
  ref
} from 'vue'
import { useMainStore } from '@/store'
import { storeToRefs } from 'pinia'
import { addStyles, addThemeStyle, addCustomStyle, type AddStylesOptions } from '@/util/theme'
import Recent from '@/components/recent/index.vue'
import EditorWithTabs from '@/components/editorWithTabs/index.vue'
import TitleBar from '@/components/titleBar/index.vue'
import StatusBar from '@/components/statusBar/index.vue'
import PathBar from '@/components/pathBar/index.vue'
import FocusBar from '@/components/focusBar/index.vue'
import SideBar from '@/components/sideBar/index.vue'
import AboutDialog from '@/components/about/index.vue'
import CommandPalette from '@/components/commandPalette/index.vue'
import ExportSettingDialog from '@/components/exportSettings/index.vue'
import Rename from '@/components/rename/index.vue'
import ImportModal from '@/components/import/index.vue'
import bus from '@/bus'
import { listenForUpdateNotice } from '@/services/updateNotice'
import { DEFAULT_STYLE } from '@/config'
import { useLayoutStore } from '@/store/layout'
import { useLogAnalysisStore } from '@/store/logAnalysis'
import { useListenForMainStore } from '@/store/listenForMain'
import { usePreferencesStore } from '@/store/preferences'
import type { WelcomeOffer } from '@shared/types/ipc'
import { useEditorStore } from '@/store/editor'
import { useCommandCenterStore } from '@/store/commandCenter'
import { useProjectStore } from '@/store/project'
import { useNotificationStore } from '@/store/notification'
import { startWindowSession } from '@/services/windowSession'

const mainStore = useMainStore()
const editorStore = useEditorStore()
const preferencesStore = usePreferencesStore()
const layoutStore = useLayoutStore()
const logAnalysisStore = useLogAnalysisStore()
const projectStore = useProjectStore()
const listenForMainStore = useListenForMainStore()
const commandCenterStore = useCommandCenterStore()
const notificationStore = useNotificationStore()

// Loaded on demand: most sessions never open the welcome guide.
const WelcomeBoard = defineAsyncComponent(() => import('@/components/welcome/index.vue'))

const timer = ref<ReturnType<typeof setTimeout> | null>(null)

const { windowActive, platform, init } = storeToRefs(mainStore)
const { showTabBar, immersive } = storeToRefs(layoutStore)
const { sourceCode, theme, documentTheme, codeTheme, accentColor, customCss, textDirection, zoom } =
  storeToRefs(preferencesStore)
const { projectTree } = storeToRefs(projectStore)
const { currentFile } = storeToRefs(editorStore)

watch(
  () => [currentFile.value?.id, currentFile.value?.readOnly, logAnalysisStore.isActive],
  () => {
    window.electron.ipcRenderer.send(
      'mt::update-document-mode',
      !!currentFile.value?.readOnly,
      !!currentFile.value,
      logAnalysisStore.isActive
    )
  },
  { immediate: true }
)

const pathname = computed(() => currentFile.value?.pathname)
const filename = computed(() => currentFile.value?.filename)
const isSaved = computed(() => currentFile.value?.isSaved)
// `markdown` is read by `<editor-with-tabs>` whose prop is `required: true`.
// In template space we render that subtree only when `hasCurrentFile` is set,
// but vue-tsc can't see through the v-if guard — coalesce to '' so the prop
// type is `string`. The `<editor-with-tabs>` mount is still gated.
const markdown = computed<string>(() => currentFile.value?.markdown ?? '')
const cursor = computed(() => currentFile.value?.cursor)
// `muyaIndexCursor` is loosely typed as `unknown` on the editor store; the
// downstream prop expects `Object | undefined`. Cast at the boundary.
const muyaIndexCursor = computed<Record<string, unknown> | undefined>(
  () => currentFile.value?.muyaIndexCursor as Record<string, unknown> | undefined
)

const hasCurrentFile = computed<boolean>(() => {
  return currentFile.value?.markdown !== undefined
})

watch([theme, documentTheme, codeTheme, accentColor], () => {
  addThemeStyle(theme.value, {
    documentTheme: documentTheme.value,
    codeTheme: codeTheme.value,
    accentColor: accentColor.value
  })
})

// The main process decides when the guide is due and which window shows it.
const welcomeOpen = ref(false)
const welcomeOffer = ref<WelcomeOffer>()
const openWelcome = async (manual: boolean): Promise<void> => {
  const offer = await window.electron.ipcRenderer.invoke('mt::claim-welcome', manual)
  if (!offer) return
  welcomeOffer.value = offer
  welcomeOpen.value = true
}
const reopenWelcome = (): void => {
  void openWelcome(true)
}
bus.on('showWelcome', reopenWelcome)
onUnmounted(() => bus.off('showWelcome', reopenWelcome))

watch(customCss, (value, oldValue) => {
  if (value !== oldValue) {
    addCustomStyle({
      customCss: value
    })
  }
})

watch(zoom, (zoomValue) => {
  bus.emit('mt::window-zoom', zoomValue)
})

const setupDragDropHandler = (): void => {
  window.addEventListener(
    'dragover',
    (e: DragEvent) => {
      if (
        editorStore.currentFile?.readOnly &&
        e.target instanceof Element &&
        e.target.closest('.mu-editor')
      ) {
        e.preventDefault()
        e.stopPropagation()
        return
      }
      if (!e.dataTransfer || !e.dataTransfer.types.length) return

      if (e.dataTransfer.types.indexOf('Files') >= 0) {
        if (
          e.dataTransfer.items.length === 1 &&
          e.dataTransfer.items[0]!.type.indexOf('image') > -1
        ) {
          // Do nothing
        } else {
          e.preventDefault()
          if (timer.value) {
            clearTimeout(timer.value)
          }
          timer.value = setTimeout(() => {
            bus.emit('importDialog', false)
          }, 300)
          bus.emit('importDialog', true)
        }
        e.dataTransfer.dropEffect = 'copy'
      } else if (e.dataTransfer.types.indexOf('text/uri-list') >= 0) {
        // A web-link / web-image drag (e.g. an <img> dragged from a browser).
        // The muya editor's own dragover/drop handlers accept these and insert
        // an image block, so leave the drop enabled — forcing dropEffect='none'
        // here would clobber the editor's 'copy' and suppress the drop event.
      } else {
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'none'
      }
    },
    false
  )
}

let stopSidebarContextMenu: (() => void) | undefined
let stopWindowSession: (() => void) | undefined
let stopEditListener: (() => void) | undefined
let stopUpdateNotice: (() => void) | undefined
onUnmounted(() => {
  stopUpdateNotice?.()
  stopSidebarContextMenu?.()
  stopWindowSession?.()
  stopEditListener?.()
})

onMounted(async () => {
  if (window.marktext?.initialState) {
    preferencesStore.SET_USER_PREFERENCE(window.marktext.initialState)
  }

  // `initialState` from bootstrap carries nullable URL params (string|null);
  // `addStyles` requires non-null `theme` / `codeFontFamily` strings.
  // Coalesce against DEFAULT_STYLE for every nullable field.
  // This must precede the session: styling a document that is already drawn lays it all
  // out twice, and the source view measures its lines in the wrong font.
  const init = window.marktext?.initialState
  const style: AddStylesOptions = {
    theme: init?.theme ?? DEFAULT_STYLE.theme,
    codeFontFamily: init?.codeFontFamily ?? DEFAULT_STYLE.codeFontFamily,
    codeFontSize: init?.codeFontSize ?? DEFAULT_STYLE.codeFontSize,
    hideScrollbar: init?.hideScrollbar ?? DEFAULT_STYLE.hideScrollbar
  }
  addStyles(style)

  mainStore.LISTEN_WIN_STATUS()
  await commandCenterStore.LISTEN_COMMAND_CENTER_BUS()
  layoutStore.LISTEN_FOR_LAYOUT()
  stopEditListener = listenForMainStore.LISTEN_FOR_EDIT()
  preferencesStore.LISTEN_FOR_VIEW()
  listenForMainStore.LISTEN_FOR_SHOW_DIALOG()
  listenForMainStore.LISTEN_FOR_PANDOC_EXPORT()
  listenForMainStore.LISTEN_FOR_PARAGRAPH_INLINE_STYLE()
  projectStore.LISTEN_FOR_UPDATE_PROJECT()
  projectStore.LISTEN_FOR_LOAD_PROJECT()
  stopSidebarContextMenu = projectStore.LISTEN_FOR_SIDEBAR_CONTEXT_MENU()
  preferencesStore.ASK_FOR_USER_PREFERENCE()
  preferencesStore.LISTEN_TOGGLE_VIEW()
  editorStore.LISTEN_SCREEN_SHOT()
  editorStore.LISTEN_FOR_READING_MODE()
  logAnalysisStore.listen()
  editorStore.LISTEN_FOR_SAVE_AS()
  editorStore.LISTEN_FOR_MOVE_TO()
  editorStore.LISTEN_FOR_SAVE()
  editorStore.REGISTER_EDITOR_COMMANDS()
  editorStore.LISTEN_FOR_RENAME()
  editorStore.LISTEN_FOR_SET_LINE_ENDING()
  editorStore.LISTEN_FOR_SET_ENCODING()
  editorStore.LISTEN_FOR_SET_FINAL_NEWLINE()
  editorStore.LISTEN_FOR_NEW_TAB()
  editorStore.LISTEN_FOR_CLOSE_TAB()
  editorStore.LISTEN_FOR_TAB_CYCLE()
  editorStore.LISTEN_FOR_SWITCH_TABS()
  editorStore.LISTEN_FOR_PRINT_SERVICE_CLEARUP()
  editorStore.LISTEN_FOR_EXPORT_SUCCESS()
  editorStore.LISTEN_FOR_FILE_CHANGE()
  editorStore.LISTEN_WINDOW_ZOOM()
  editorStore.LISTEN_FOR_RELOAD_IMAGES()
  editorStore.LISTEN_FOR_CONTEXT_MENU()

  notificationStore.listenForNotification()
  stopUpdateNotice = listenForUpdateNotice(welcomeOpen)

  stopWindowSession = await startWindowSession()
  void openWelcome(false)

  setupDragDropHandler()
})
</script>

<style scoped>
.editor-placeholder,
.editor-container {
  display: flex;
  flex-direction: row;
  position: absolute;
  width: 100vw;
  height: 100vh;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
}
.editor-container .hide {
  z-index: -1;
  opacity: 0;
  position: absolute;
  left: -10000px;
}
.editor-placeholder {
  background: var(--editorBgColor);
}
.editor-middle {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 100vh;
  position: relative;
  & > .editor {
    flex: 1;
  }
}
</style>
