<template>
  <div class="pref-file-associations">
    <p
      v-if="isWindowsPlatform"
      class="category-summary"
    >
      {{ t('preferences.fileAssociations.description') }}
    </p>

    <div
      v-if="environmentNotice"
      class="assoc-notice"
      role="status"
    >
      {{ environmentNotice }}
    </div>

    <div
      v-if="isWindowsPlatform"
      class="assoc-toolbar"
    >
      <div class="assoc-selection-actions">
        <el-button
          size="small"
          :disabled="allSelected"
          @click="selectAll"
        >
          {{ t('preferences.fileAssociations.selectAll') }}
        </el-button>
        <el-button
          size="small"
          :disabled="noneSelected"
          @click="deselectAll"
        >
          {{ t('preferences.fileAssociations.deselectAll') }}
        </el-button>
        <span class="assoc-count">
          {{ t('preferences.fileAssociations.selectedCount', { count: selectedExtensions.length, total: catalog.length }) }}
        </span>
      </div>
      <div class="assoc-system-actions">
        <el-button
          type="primary"
          size="small"
          :loading="registering"
          :disabled="!snapshot.canRegister || registering"
          @click="registerSelected"
        >
          {{ t('preferences.fileAssociations.registerSelected') }}
        </el-button>
        <el-button
          v-if="isWindowsPlatform"
          size="small"
          @click="openWindowsDefaultApps"
        >
          {{ t('preferences.fileAssociations.openDefaultApps') }}
        </el-button>
      </div>
    </div>

    <p
      v-if="isWindowsPlatform && actionFeedback"
      class="assoc-feedback"
      :class="`is-${actionFeedback.type}`"
      role="status"
    >
      {{ actionFeedback.message }}
    </p>

    <div
      v-for="group in groupedCatalog"
      :key="group.kind"
      class="assoc-group"
    >
      <h5 class="assoc-group-title">
        {{ t(group.titleKey) }}
      </h5>
      <ul
        class="assoc-list"
        :aria-label="t(group.titleKey)"
      >
        <li
          v-for="item in group.items"
          :id="item.ext === 'md' ? 'setting-fileAssociations' : undefined"
          :key="item.ext"
          class="assoc-row"
        >
          <label
            class="assoc-choice"
            :class="{ 'is-readonly': !isWindowsPlatform }"
          >
            <input
              v-if="isWindowsPlatform"
              type="checkbox"
              class="assoc-checkbox"
              :checked="selectedSet.has(item.ext)"
              @change="toggleExtension(item.ext, ($event.target as HTMLInputElement).checked)"
            >
            <span class="assoc-ext">.{{ item.ext }}</span>
            <span class="assoc-meta">
              <span class="assoc-desc">
                {{ t(item.descriptionKey) }}
                <span
                  v-if="item.primary"
                  class="assoc-primary-badge"
                >
                  {{ t('preferences.fileAssociations.primaryBadge') }}
                </span>
              </span>
            </span>
          </label>
          <div
            v-if="isWindowsPlatform"
            class="assoc-status"
          >
            <span
              class="assoc-state-tag"
              :class="statusFor(item.ext).registered ? 'is-active' : 'is-muted'"
            >
              {{ t(statusFor(item.ext).registered
                ? 'preferences.fileAssociations.status.registered'
                : 'preferences.fileAssociations.status.notRegistered') }}
            </span>
            <span
              class="assoc-state-tag"
              :class="defaultClass(statusFor(item.ext).defaultState)"
            >
              {{ defaultLabel(statusFor(item.ext).defaultState) }}
            </span>
          </div>
        </li>
      </ul>
    </div>

    <setting-note
      v-if="isWindowsPlatform"
      class="assoc-footnote"
    >
      {{ t('preferences.fileAssociations.windowsNote') }}
    </setting-note>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import {
  FILE_ASSOCIATION_CATALOG,
  normalizeFileAssociationSelection,
  type DocumentKind,
  type FileAssociationExtension
} from 'common/filesystem/fileFormats'
import type {
  DefaultAppState,
  FileAssociationStatusItem,
  FileAssociationsSnapshot
} from '@shared/types/fileAssociations'
import { usePreferencesStore } from '@/store/preferences'
import SettingNote from '../common/settingNote.vue'

const { t } = useI18n()
const preferencesStore = usePreferencesStore()
const { fileAssociations } = storeToRefs(preferencesStore)

const catalog = FILE_ASSOCIATION_CATALOG
const isWindowsPlatform = window.electron?.process?.platform === 'win32'
const registering = ref(false)
const actionFeedback = ref<{ type: 'success' | 'error' | 'info'; message: string } | null>(null)
const snapshot = ref<FileAssociationsSnapshot>({
  supported: false,
  canRegister: false,
  unavailableReason: null,
  executablePath: null,
  installerSelection: null,
  hasExplicitPreference: false,
  items: catalog.map((item) => ({
    ext: item.ext,
    progId: item.progId,
    registered: false,
    defaultState: 'unknown',
    currentDefaultProgId: null
  }))
})

const selectedOverride = ref<FileAssociationExtension[] | null>(null)
const selectedExtensions = computed(() =>
  normalizeFileAssociationSelection(
    selectedOverride.value ??
      (Array.isArray(fileAssociations.value) ? fileAssociations.value : ['md'])
  )
)
const selectedSet = computed(() => new Set<FileAssociationExtension>(selectedExtensions.value))
const allSelected = computed(() => selectedExtensions.value.length === catalog.length)
const noneSelected = computed(() => selectedExtensions.value.length === 0)

const groups: Array<{ kind: DocumentKind; titleKey: string }> = [
  { kind: 'markdown', titleKey: 'preferences.fileAssociations.groups.markdown' },
  { kind: 'plaintext', titleKey: 'preferences.fileAssociations.groups.plaintext' },
  { kind: 'config', titleKey: 'preferences.fileAssociations.groups.config' }
]
const groupedCatalog = computed(() =>
  groups.map((group) => ({
    ...group,
    items: catalog.filter((item) => item.kind === group.kind)
  }))
)

const statusMap = computed(() => {
  const map = new Map<FileAssociationExtension, FileAssociationStatusItem>()
  for (const item of snapshot.value.items) {
    map.set(item.ext, item)
  }
  return map
})

const statusFor = (ext: FileAssociationExtension): FileAssociationStatusItem =>
  statusMap.value.get(ext) ?? {
    ext,
    progId: '',
    registered: false,
    defaultState: 'unknown',
    currentDefaultProgId: null
  }

const environmentNotice = computed(() => {
  if (snapshot.value.unavailableReason === 'non-windows') {
    return t('preferences.fileAssociations.unavailableNonWindows')
  }
  if (snapshot.value.unavailableReason === 'unpackaged') {
    return t('preferences.fileAssociations.unavailableUnpackaged')
  }
  return ''
})

const defaultLabel = (state: DefaultAppState): string => {
  switch (state) {
    case 'default':
      return t('preferences.fileAssociations.status.defaultApp')
    case 'other':
      return t('preferences.fileAssociations.status.otherDefault')
    case 'none':
      return t('preferences.fileAssociations.status.noDefault')
    default:
      return t('preferences.fileAssociations.status.defaultUnconfirmed')
  }
}

const defaultClass = (state: DefaultAppState): string => {
  if (state === 'default') return 'is-default'
  if (state === 'other') return 'is-other'
  return 'is-muted'
}

const persistSelection = (next: FileAssociationExtension[]): void => {
  const normalized = normalizeFileAssociationSelection(next)
  selectedOverride.value = normalized
  preferencesStore.SET_SINGLE_PREFERENCE({
    type: 'fileAssociations',
    value: normalized
  })
}

const toggleExtension = (ext: FileAssociationExtension, checked: boolean): void => {
  const next = new Set(selectedExtensions.value)
  if (checked) next.add(ext)
  else next.delete(ext)
  actionFeedback.value = null
  persistSelection([...next])
}

const selectAll = (): void => {
  actionFeedback.value = null
  persistSelection(catalog.map((item) => item.ext))
}

const deselectAll = (): void => {
  actionFeedback.value = null
  persistSelection([])
}

const loadStatus = async(): Promise<void> => {
  try {
    const result = await window.electron.ipcRenderer.invoke('mt::file-associations::get-status')
    snapshot.value = result
    if (!result.hasExplicitPreference && result.installerSelection !== null) {
      selectedOverride.value = normalizeFileAssociationSelection(result.installerSelection)
    }
  } catch {
    // Keep safe unknown defaults when status cannot be read.
  }
}

const registerSelected = async(): Promise<void> => {
  if (!snapshot.value.canRegister || registering.value) return
  registering.value = true
  actionFeedback.value = null
  try {
    const result = await window.electron.ipcRenderer.invoke(
      'mt::file-associations::register',
      [...selectedExtensions.value]
    )
    snapshot.value = result.snapshot
    if (result.ok) {
      actionFeedback.value = {
        type: 'success',
        message: t('preferences.fileAssociations.registerSuccess', {
          count: result.registered.length
        })
      }
    } else {
      actionFeedback.value = {
        type: 'error',
        message: t('preferences.fileAssociations.registerFailed')
      }
    }
  } catch {
    actionFeedback.value = {
      type: 'error',
      message: t('preferences.fileAssociations.registerFailed')
    }
  } finally {
    registering.value = false
  }
}

const openWindowsDefaultApps = async(): Promise<void> => {
  const opened = await window.electron.ipcRenderer.invoke(
    'mt::file-associations::open-system-settings'
  )
  if (!opened) {
    actionFeedback.value = {
      type: 'info',
      message: t('preferences.fileAssociations.openDefaultAppsFailed')
    }
  }
}

onMounted(() => {
  void loadStatus()
})
</script>

<style scoped>
.category-summary {
  margin: 8px 0 20px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--editorColor80);
}
.assoc-notice {
  margin: 0 0 18px;
  padding: 10px 14px;
  border: 1px solid var(--editorColor10);
  border-radius: 6px;
  background: var(--sideBarBgColor);
  color: var(--editorColor80);
  font-size: 13px;
  line-height: 1.5;
}
.assoc-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--editorColor10);
}
.assoc-selection-actions,
.assoc-system-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.assoc-count {
  font-size: 12px;
  color: var(--editorColor50);
  margin-left: 4px;
}
.assoc-feedback {
  margin: 0 0 16px;
  font-size: 13px;
  line-height: 1.45;
  color: var(--editorColor80);
}
.assoc-feedback.is-success {
  color: var(--mc-ui-accent, var(--themeColor));
}
.assoc-feedback.is-error {
  color: #b42318;
}
.assoc-group {
  margin: 22px 0;
}
.assoc-group-title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--editorColor80);
}
.assoc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  border: 1px solid var(--editorColor10);
  border-radius: 6px;
}
.assoc-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--editorColor10);
  font-size: 13px;
}
.assoc-row:last-child {
  border-bottom: none;
}
.assoc-choice {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1 1 240px;
  cursor: pointer;
}
.assoc-choice.is-readonly {
  cursor: default;
}
.assoc-checkbox {
  appearance: none;
  -webkit-appearance: none;
  width: 16px;
  height: 16px;
  margin: 0;
  border-radius: 4px;
  border: 1px solid var(--editorColor50);
  background: transparent;
  cursor: pointer;
  flex-shrink: 0;
  display: inline-grid;
  place-content: center;
  transition: background-color 120ms ease, border-color 120ms ease;
}
.assoc-checkbox:checked {
  background: var(--mc-ui-accent, var(--themeColor));
  border-color: var(--mc-ui-accent, var(--themeColor));
}
.assoc-checkbox:checked::after {
  content: '';
  width: 8px;
  height: 4px;
  border-left: 2px solid #ffffff;
  border-bottom: 2px solid #ffffff;
  transform: translateY(-1px) rotate(-45deg);
}
.assoc-checkbox:hover {
  border-color: var(--mc-ui-accent, var(--themeColor));
}
.assoc-checkbox:focus-visible {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: 2px;
}
.assoc-ext {
  min-width: 82px;
  font-family: var(--mc-font-mono, monospace);
  font-size: 13px;
  font-weight: 600;
  color: var(--editorColor);
}
.assoc-meta {
  min-width: 0;
  color: var(--editorColor80);
}
.assoc-desc {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.assoc-primary-badge {
  font-size: 11px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 4px;
  border: 1px solid var(--mc-ui-accent, var(--themeColor));
  color: var(--mc-ui-accent, var(--themeColor));
}
.assoc-status {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.assoc-state-tag {
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 4px;
  border: 1px solid var(--editorColor10);
  white-space: nowrap;
}
.assoc-state-tag.is-active,
.assoc-state-tag.is-default {
  color: var(--mc-ui-accent, var(--themeColor));
  border-color: var(--mc-ui-accent, var(--themeColor));
}
.assoc-state-tag.is-other {
  color: var(--editorColor80);
}
.assoc-state-tag.is-muted {
  color: var(--editorColor50);
}
.assoc-footnote {
  margin-top: 16px;
}
</style>
