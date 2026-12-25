<template>
  <div class="pref-updates">
    <p class="category-summary">
      {{ t('preferences.updates.description') }}
    </p>

    <dl class="info-panel">
      <div class="info-row">
        <dt>{{ t('preferences.updates.platform') }}</dt>
        <dd>{{ platformName }}</dd>
      </div>
      <div
        v-if="snapshot?.kind"
        class="info-row"
      >
        <dt>{{ t('preferences.updates.distribution') }}</dt>
        <dd>{{ t('preferences.updates.formats.' + snapshot.kind) }}</dd>
      </div>
      <div class="info-row">
        <dt>{{ t('preferences.updates.currentVersion') }}</dt>
        <dd>{{ snapshot?.installedVersion ?? '—' }}</dd>
      </div>
      <div class="info-row">
        <dt>{{ t('preferences.updates.availableVersion') }}</dt>
        <dd>{{ snapshot?.availableVersion ?? '—' }}</dd>
      </div>
      <div class="info-row">
        <dt>{{ t('preferences.updates.lastCheck') }}</dt>
        <dd>{{ lastChecked }}</dd>
      </div>
      <div
        v-if="snapshot?.availableVersion"
        class="info-row"
      >
        <dt>{{ t('preferences.updates.signature') }}</dt>
        <dd>{{ t(snapshot.manifestVerified ? 'preferences.updates.verified' : 'preferences.updates.pending') }}</dd>
      </div>
      <div
        v-if="snapshot?.availableVersion"
        class="info-row"
      >
        <dt>{{ t('preferences.updates.integrity') }}</dt>
        <dd>{{ t(snapshot.integrityVerified ? 'preferences.updates.verified' : 'preferences.updates.pending') }}</dd>
      </div>
    </dl>

    <bool
      id="setting-automaticUpdateChecks"
      :description="preferenceLabel('automaticUpdateChecks')"
      :notes="t('preferences.updates.automaticDetail')"
      :bool="preferences.automaticUpdateChecks"
      :disable="disabled"
      :on-change="setAutomatic"
    />

    <div class="update-actions">
      <el-button
        :type="snapshot?.availableVersion ? 'default' : 'primary'"
        :disabled="disabled || busy || snapshot?.phase === 'ready'"
        @click="run('mt::updates::check')"
      >
        {{ t('preferences.updates.check') }}
      </el-button>
      <el-button
        v-if="canDownload"
        type="primary"
        @click="run('mt::updates::download')"
      >
        {{ t(snapshot?.phase === 'available' ? 'preferences.updates.download' : 'preferences.updates.retry') }}
      </el-button>
      <el-button
        v-if="verifiedDownload"
        type="primary"
        @click="run('mt::updates::use-download')"
      >
        {{ t(downloadActionLabel) }}
      </el-button>
      <el-button
        v-if="snapshot?.phase === 'downloading' || (snapshot?.phase === 'verifying' && !snapshot.integrityVerified)"
        @click="run('mt::updates::cancel')"
      >
        {{ t('preferences.updates.cancel') }}
      </el-button>
    </div>
    <p
      v-if="statusMessage"
      class="update-status"
      :class="outcome && 'is-' + outcome"
      role="status"
    >
      <el-icon
        v-if="outcome"
        aria-hidden="true"
      >
        <component :is="outcomeIcons[outcome]" />
      </el-icon>
      <span>{{ statusMessage }}</span>
    </p>
    <progress
      v-if="snapshot?.phase === 'downloading'"
      class="update-progress"
      :aria-label="t('preferences.updates.progress')"
      :value="snapshot.percent"
      max="100"
    />
    <setting-note
      v-if="verifiedDownload?.platform === 'win32'"
      class="updates-note"
    >
      {{ t('preferences.updates.windowsTrustNotice') }}
    </setting-note>
    <setting-note
      v-if="installationNote"
      class="updates-note"
    >
      {{ t(installationNote) }}
    </setting-note>

    <details
      v-if="snapshot?.notes"
      class="update-notes"
    >
      <summary>{{ t('preferences.updates.notes') }}</summary>
      <p>{{ snapshot.notes }}</p>
    </details>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, shallowRef, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { CircleCheckFilled, CircleCloseFilled, InfoFilled } from '@element-plus/icons-vue'
import type { UpdateSnapshot } from '@shared/types/updates'
import { usePreferencesStore } from '@/store/preferences'
import { preferenceLabel } from '../registry'
import Bool from '../common/bool/index.vue'
import SettingNote from '../common/settingNote.vue'

const { t, locale } = useI18n()
const preferences = usePreferencesStore()
const snapshot = shallowRef<UpdateSnapshot>()
const ipcError = ref(false)
const ipc = window.electron.ipcRenderer
const disabled = computed(() => !snapshot.value || snapshot.value.phase === 'disabled')
const busy = computed(() => ['checking', 'downloading', 'verifying', 'installing'].includes(snapshot.value?.phase ?? ''))
const canDownload = computed(() => snapshot.value?.manifestVerified &&
  ['available', 'canceled', 'error'].includes(snapshot.value.phase))
const verifiedDownload = computed(() => {
  const update = snapshot.value
  return update?.phase === 'ready' && update.manifestVerified && update.integrityVerified ? update : null
})
const platformName = computed(() => {
  const update = snapshot.value
  if (!update) return '—'
  const { platform, arch } = update
  const name = ['win32', 'linux', 'darwin'].includes(platform) ? t('preferences.updates.platforms.' + platform) : platform
  return `${name} · ${arch}`
})
const downloadActionLabel = computed(() => {
  if (verifiedDownload.value?.kind === 'nsis') return 'preferences.updates.install'
  if (verifiedDownload.value?.kind === 'appimage') return 'preferences.updates.closeAndShow'
  return 'preferences.updates.showDownload'
})
const installationNote = computed(() => {
  const update = snapshot.value
  if (!update) return null
  if (update.kind === 'appimage') return 'preferences.updates.appImage'
  if (update.kind === 'deb') return 'preferences.updates.deb'
  if (!verifiedDownload.value) return null
  if (update.kind === 'dmg') return 'preferences.updates.macDmg'
  if (update.kind === 'zip') return update.platform === 'darwin' ? 'preferences.updates.macZip' : 'preferences.updates.zip'
  if (update.kind === 'portable') return 'preferences.updates.portable'
  return null
})

const lastChecked = computed(() => snapshot.value?.lastChecked
  ? new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(snapshot.value.lastChecked)
  : t('preferences.updates.never'))
const statusMessage = computed(() => {
  if (ipcError.value) return t('preferences.updates.errors.storage')
  if (!snapshot.value || snapshot.value.phase === 'idle') return ''
  if (snapshot.value.error) return t('preferences.updates.errors.' + snapshot.value.error)
  if (snapshot.value.phase === 'downloading')
    return t('preferences.updates.states.downloading', { percent: snapshot.value.percent })
  if (snapshot.value.phase === 'disabled')
    return t(snapshot.value.platform === 'darwin' ? 'preferences.updates.macUnavailable' : 'preferences.updates.unsupported')
  if (snapshot.value.phase === 'ready' && !verifiedDownload.value)
    return t('preferences.updates.errors.integrity')
  return t('preferences.updates.states.' + snapshot.value.phase)
})

// The three results of a check read differently at a glance: icon and colour, besides the text.
const outcomeIcons = { error: CircleCloseFilled, current: CircleCheckFilled, available: InfoFilled }
const outcome = computed(() => {
  if (ipcError.value || snapshot.value?.error) return 'error'
  const phase = snapshot.value?.phase
  return phase === 'current' || phase === 'available' ? phase : null
})

const setAutomatic = (value: boolean) => preferences.SET_SINGLE_PREFERENCE({ type: 'automaticUpdateChecks', value })
type UpdateAction = 'mt::updates::check' | 'mt::updates::download' | 'mt::updates::cancel' | 'mt::updates::use-download'
const run = async(action: UpdateAction) => {
  ipcError.value = false
  try {
    await ipc.invoke(action)
  } catch {
    ipcError.value = true
  }
}

let unsubscribe: (() => void) | undefined
onMounted(async() => {
  let receivedState = false
  unsubscribe = ipc.on('mt::updates::state', (_event, next) => {
    receivedState = true
    snapshot.value = next
  })
  try {
    const initial = await ipc.invoke('mt::updates::get')
    if (!receivedState) snapshot.value = initial
  } catch {
    ipcError.value = true
  }
})
onUnmounted(() => unsubscribe?.())
</script>

<style scoped>
.category-summary {
  margin: 8px 0 20px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--editorColor80);
}
.info-panel {
  margin: 0 0 12px;
  border: 1px solid var(--editorColor10);
  border-radius: 6px;
  padding: 4px 16px;
}
.info-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 16px;
  padding: 10px 0;
  border-bottom: 1px solid var(--editorColor10);
  font-size: 13px;
}
.info-row:last-child {
  border-bottom: none;
}
.info-row dt {
  color: var(--editorColor80);
}
.info-row dd {
  margin: 0;
  font-weight: 500;
  color: var(--editorColor);
}
.update-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}
.update-actions :deep(.el-button) {
  margin: 0;
  max-width: 100%;
  height: auto;
  min-height: 32px;
  white-space: normal;
}
.update-status, .update-notes, .updates-note {
  margin-top: 12px;
  font-size: 13px;
  line-height: 1.55;
}
.update-status {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.update-status .el-icon {
  flex-shrink: 0;
  margin-top: 2px;
  font-size: 16px;
}
.is-current .el-icon {
  color: var(--el-color-success);
}
.is-available .el-icon {
  color: var(--mc-accent-strong, var(--themeColor));
}
.is-error .el-icon {
  color: var(--el-color-danger);
}
.update-progress {
  width: 100%;
  accent-color: var(--mc-accent-strong, var(--themeColor));
}
.update-notes summary {
  cursor: pointer;
}
.update-notes p {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 240px;
  overflow: auto;
}
</style>
