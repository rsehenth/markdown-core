<template>
  <div
    class="app-toolbar title-no-drag"
    role="toolbar"
    :aria-label="t(group === 'start' ? 'toolbar.fileActions' : 'toolbar.viewActions')"
  >
    <template v-if="group === 'start'">
      <icon-tooltip :content="t('toolbar.toggleSidebar')">
        <button
          type="button"
          class="plain-button tool-button"
          data-action="sidebar"
          :aria-label="t('toolbar.toggleSidebar')"
          :aria-pressed="showSideBar"
          @click.stop="toggleSideBar"
        >
          <svg
            class="tool-icon"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M4 5h16v14H4zM9 5v14" />
          </svg>
        </button>
      </icon-tooltip>
      <icon-tooltip :content="t('toolbar.newDocument')">
        <button
          type="button"
          class="plain-button tool-button"
          data-action="new"
          :aria-label="t('toolbar.newDocument')"
          @click.stop="newDocument"
        >
          <el-icon><DocumentAdd /></el-icon>
        </button>
      </icon-tooltip>
      <icon-tooltip :content="t('toolbar.openFile')">
        <button
          type="button"
          class="plain-button tool-button"
          data-action="open"
          :aria-label="t('toolbar.openFile')"
          @click.stop="openFile"
        >
          <el-icon><FolderOpened /></el-icon>
        </button>
      </icon-tooltip>
      <icon-tooltip :content="t('toolbar.save')">
        <button
          type="button"
          class="plain-button tool-button"
          data-action="save"
          :aria-label="t('toolbar.save')"
          :disabled="!currentFile || currentFile.readOnly"
          @click.stop="editorStore.FILE_SAVE()"
        >
          <svg
            class="tool-icon"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6" />
          </svg>
        </button>
      </icon-tooltip>
      <icon-tooltip :content="printHint">
        <button
          type="button"
          class="plain-button tool-button"
          data-action="print"
          :aria-label="t('toolbar.print')"
          :disabled="!currentFile"
          @click.stop="bus.emit('showExportDialog', 'print')"
        >
          <svg
            class="tool-icon"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path d="M7 9V4h10v5M7 17H4V9h16v8h-3M7 14h10v6H7z" />
          </svg>
        </button>
      </icon-tooltip>
      <!-- The four file actions fold into one button when the window is narrow. -->
      <el-dropdown
        class="file-overflow"
        trigger="click"
        popper-class="toolbar-theme-menu"
        @command="runFileAction"
      >
        <button
          type="button"
          class="plain-button tool-button"
          data-action="file-menu"
          :title="t('toolbar.fileActions')"
          :aria-label="t('toolbar.fileActions')"
        >
          <el-icon><MoreFilled /></el-icon>
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <el-dropdown-item command="new">
              {{ t('toolbar.newDocument') }}
            </el-dropdown-item>
            <el-dropdown-item command="open">
              {{ t('toolbar.openFile') }}
            </el-dropdown-item>
            <el-dropdown-item
              command="save"
              :disabled="!currentFile || currentFile.readOnly"
            >
              {{ t('toolbar.save') }}
            </el-dropdown-item>
            <el-dropdown-item
              command="print"
              :disabled="!currentFile"
            >
              {{ t('toolbar.print') }}
            </el-dropdown-item>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
    </template>

    <template v-else>
      <template v-if="currentFile">
        <icon-tooltip :content="copyHint">
          <button
            type="button"
            class="plain-button tool-button labelled"
            data-action="copy-all"
            :class="{ success: copied }"
            :aria-label="t('toolbar.copyAll')"
            @click.stop="copyAll"
          >
            <el-icon>
              <Check v-if="copied" />
              <CopyDocument v-else />
            </el-icon>
            <span class="tool-label">{{ t(copied ? 'toolbar.copied' : 'toolbar.copyAll') }}</span>
          </button>
        </icon-tooltip>
        <span
          class="visually-hidden"
          aria-live="polite"
        >{{ copied ? t('toolbar.copied') : '' }}</span>

        <div
          class="mode-switcher"
          role="group"
          :aria-label="t('toolbar.viewMode')"
        >
          <button
            v-for="option of modeOptions"
            :key="option.value"
            type="button"
            class="plain-button tool-button labelled"
            :data-mode="option.value"
            :title="t(option.label)"
            :aria-label="t(option.label)"
            :aria-pressed="mode === option.value"
            :disabled="!!currentFile.modeChanging"
            @click.stop="setMode(option.value)"
          >
            <el-icon v-if="option.icon">
              <component :is="option.icon" />
            </el-icon>
            <svg
              v-else
              class="tool-icon"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="m8 7-5 5 5 5m8-10 5 5-5 5" />
            </svg>
            <span class="tool-label">{{ t(option.label) }}</span>
          </button>
        </div>
      </template>

      <el-dropdown
        trigger="click"
        max-height="60vh"
        popper-class="toolbar-theme-menu"
        @command="selectTheme"
      >
        <button
          type="button"
          class="plain-button tool-button"
          data-action="theme"
          :title="t('toolbar.theme')"
          :aria-label="t('toolbar.theme')"
          @click.stop
        >
          <el-icon><Brush /></el-icon>
        </button>
        <template #dropdown>
          <el-dropdown-menu>
            <li
              v-if="documentTheme || codeTheme"
              class="theme-heading"
              role="presentation"
            >
              {{ t('preferences.theme.interfaceTheme') }}
            </li>
            <template
              v-for="section of themeSections"
              :key="section.label"
            >
              <li
                class="theme-heading"
                role="presentation"
              >
                {{ t(section.label) }}
              </li>
              <el-dropdown-item
                v-for="item of section.items"
                :key="item.name"
                :command="item.name"
                :class="{ current: theme === item.name }"
                :aria-current="theme === item.name"
              >
                {{ themeLabel(item.name) }}
              </el-dropdown-item>
            </template>
          </el-dropdown-menu>
        </template>
      </el-dropdown>
      <icon-tooltip
        :content="t('toolbar.settings')"
        placement="bottom-end"
      >
        <button
          type="button"
          class="plain-button tool-button"
          data-action="settings"
          :aria-label="t('toolbar.settings')"
          @click.stop="projectStore.OPEN_SETTING_WINDOW()"
        >
          <el-icon><Setting /></el-icon>
        </button>
      </icon-tooltip>

      <icon-tooltip
        v-if="currentFile"
        :content="t('formatPanel.title')"
        placement="bottom-end"
      >
        <button
          type="button"
          class="plain-button tool-button"
          data-action="format-panel"
          :aria-label="t('formatPanel.title')"
          :aria-pressed="formatPanelShown"
          @mousedown.prevent
          @click.stop="toggleFormatPanel"
        >
          <span
            class="tool-glyph"
            aria-hidden="true"
          >A</span>
        </button>
      </icon-tooltip>
    </template>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  markRaw,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  type Component
} from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import {
  Brush,
  Check,
  CopyDocument,
  DocumentAdd,
  EditPen,
  FolderOpened,
  MoreFilled,
  Reading,
  Setting
} from '@element-plus/icons-vue'
import IconTooltip from '@/components/iconTooltip/index.vue'
import bus from '@/bus'
import notice from '@/services/notification'
import { useCommandCenterStore } from '@/store/commandCenter'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { usePreferencesStore } from '@/store/preferences'
import { useProjectStore } from '@/store/project'
import { themes, themeLabel } from '@/prefComponents/theme/config'
import { isDarkThemeId } from 'common/theme'
import { getDocumentFormat } from 'common/filesystem/fileFormats'
import {
  copyDocumentMarkdown,
  documentMode,
  switchDocumentMode,
  type DocumentMode
} from './documentActions'
import { useLogAnalysisStore } from '@/store/logAnalysis'

const props = defineProps<{ group: 'start' | 'end' }>()

const { t } = useI18n()
const editorStore = useEditorStore()
const projectStore = useProjectStore()
const preferencesStore = usePreferencesStore()
const { currentFile } = storeToRefs(editorStore)
const { sourceCode, theme, documentTheme, codeTheme, followSystemTheme } =
  storeToRefs(preferencesStore)
const layoutStore = useLayoutStore()
const { sideBarShown: showSideBar, formatPanelShown } = storeToRefs(layoutStore)

const commandCenter = useCommandCenterStore()
// The user may rebind the shortcut, so the hint reads the active binding.
const copyHint = computed(() => {
  const shortcut = commandCenter.activeKeybindings['edit.copy-all']
  return shortcut ? `${t('toolbar.copyAllHint')} (${shortcut})` : t('toolbar.copyAllHint')
})

const printHint = computed(() => {
  const shortcut = commandCenter.activeKeybindings['file.print']
  return shortcut ? `${t('toolbar.print')} (${shortcut})` : t('toolbar.print')
})

const isMarkdownTab = computed(() =>
  getDocumentFormat(currentFile.value?.pathname || currentFile.value?.filename || '').usesMarkdownEngine
)
const allModeOptions: { value: DocumentMode; label: string; icon: Component | null }[] = [
  { value: 'read', label: 'toolbar.read', icon: markRaw(Reading) },
  { value: 'edit', label: 'toolbar.edit', icon: markRaw(EditPen) },
  { value: 'source', label: 'toolbar.source', icon: null }
]
const modeOptions = computed(() =>
  isMarkdownTab.value ? allModeOptions : allModeOptions.filter((option) => option.value !== 'edit')
)
const mode = computed(() =>
  documentMode(!!currentFile.value?.readOnly, sourceCode.value || !isMarkdownTab.value)
)

const themeSections = [
  { label: 'toolbar.lightThemes', items: themes.filter(({ name }) => !isDarkThemeId(name)) },
  { label: 'toolbar.darkThemes', items: themes.filter(({ name }) => isDarkThemeId(name)) }
]

const toggleSideBar = (): void => bus.emit('view:toggle-layout-entry', 'showSideBar')
// `detail` is 0 for a keyboard activation: Tab cannot leave the editor, so move there.
const toggleFormatPanel = async (event: MouseEvent): Promise<void> => {
  // Formatting means editing, so leave the read-only analysis view first.
  useLogAnalysisStore().close()
  layoutStore.TOGGLE_FORMAT_PANEL()
  if (event.detail !== 0 || !formatPanelShown.value) return
  await nextTick()
  document
    .querySelector<HTMLElement>('#format-panel section :is(button, input):not(:disabled)')
    ?.focus()
}
const newDocument = (): void => editorStore.NEW_UNTITLED_TAB({})
const openFile = (): void => window.electron.ipcRenderer.send('mt::cmd-open-file')
const runFileAction = (action: 'new' | 'open' | 'save' | 'print'): void => {
  if (action === 'new') newDocument()
  else if (action === 'open') openFile()
  else if (action === 'save') editorStore.FILE_SAVE()
  else bus.emit('showExportDialog', 'print')
}

const setMode = (target: DocumentMode): void => {
  const tabId = currentFile.value?.id
  if (!tabId) return
  // Choosing a mode leaves Log Analysis and shows that mode.
  useLogAnalysisStore().close()
  void switchDocumentMode(target, {
    setReadOnly: (value) => editorStore.SET_READ_ONLY(tabId, value),
    sourceCode: () => sourceCode.value,
    toggleSourceCode: () => bus.emit('view:toggle-view-entry', 'sourceCode')
  })
}

const selectTheme = (name: string): void => {
  // An explicit pick would otherwise be overwritten at the next system appearance change.
  if (followSystemTheme.value) {
    preferencesStore.SET_SINGLE_PREFERENCE({ type: 'followSystemTheme', value: false })
  }
  preferencesStore.SET_SINGLE_PREFERENCE({ type: 'theme', value: name })
}

const copied = ref(false)
let copiedTimer: ReturnType<typeof setTimeout> | undefined

const copyAll = async (): Promise<void> => {
  const file = currentFile.value
  if (!file) return
  const ok = await copyDocumentMarkdown({
    flush: () => editorStore.flushActiveEditor(),
    markdown: () => file.markdown,
    crlf: () => file.adjustLineEndingOnSave,
    writeText: (text) => window.electron.clipboard.writeText(text)
  })
  clearTimeout(copiedTimer)
  copied.value = ok
  if (ok) {
    copiedTimer = setTimeout(() => (copied.value = false), 1800)
  } else {
    notice.notify({
      title: t('toolbar.copyFailed'),
      message: t('toolbar.copyFailedDetail'),
      type: 'error',
      showConfirm: false
    })
  }
}

// The menu, the shortcut and the command palette arrive here, so all share the button's feedback.
const onCopyAll = (): void => void copyAll()
onMounted(() => {
  if (props.group === 'end') bus.on('copyAll', onCopyAll)
})
onBeforeUnmount(() => {
  bus.off('copyAll', onCopyAll)
  clearTimeout(copiedTimer)
})
</script>

<style scoped>
.app-toolbar {
  display: flex;
  align-items: center;
  gap: var(--mc-space-1);
  height: 100%;
  font-family: var(--mc-font-ui);
}
.tool-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-width: 26px;
  height: 26px;
  padding: 0 5px;
  border-radius: var(--mc-radius);
  color: var(--editorColor);
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
}
.tool-button .el-icon {
  font-size: 16px;
}
.tool-icon {
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.tool-glyph {
  font-family: var(--mc-font-ui);
  font-size: 17px;
  font-weight: 700;
}
.tool-button:hover:not(:disabled) {
  background: var(--editorColor10);
  color: var(--editorColor);
}
.tool-button:disabled {
  opacity: 0.4;
}
.tool-button.success {
  color: var(--mc-ui-accent, var(--themeColor));
}
.mode-switcher {
  display: inline-flex;
  gap: 2px;
  padding: 1px;
  border: 1px solid var(--editorColor10);
  border-radius: calc(var(--mc-radius) + 2px);
}
.mode-switcher .tool-button {
  height: 22px;
}
.mode-switcher .tool-button[aria-pressed='true'] {
  background: var(--themeColor20);
  color: var(--editorColor);
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.file-overflow {
  display: none;
}
/* Below this the two groups leave the document path no room. */
@media (max-width: 760px) {
  .tool-button:is([data-action='new'], [data-action='open'], [data-action='save'], [data-action='print']) {
    display: none;
  }
  .file-overflow {
    display: inline-flex;
  }
}
@media (max-width: 1180px) {
  .tool-label {
    display: none;
  }
}
</style>

<style>
/* Element Plus paints dropdowns white; follow the active theme instead. */
.el-popper.toolbar-theme-menu {
  --el-bg-color-overlay: var(--floatBgColor);
  --el-text-color-regular: var(--editorColor);
  --el-dropdown-menuItem-hover-fill: var(--floatHoverColor);
  --el-dropdown-menuItem-hover-color: var(--editorColor);
  background: var(--floatBgColor);
  border-color: var(--floatBorderColor);
}
.toolbar-theme-menu .el-dropdown-menu {
  background: var(--floatBgColor);
}
.toolbar-theme-menu .el-popper__arrow {
  display: none;
}
.toolbar-theme-menu .theme-heading {
  padding: 6px 16px 2px;
  font-size: 11px;
  font-weight: 600;
  color: var(--editorColor50);
  list-style: none;
}
.toolbar-theme-menu .el-dropdown-menu__item.current {
  color: var(--mc-ui-accent, var(--themeColor));
  font-weight: 600;
}
</style>
