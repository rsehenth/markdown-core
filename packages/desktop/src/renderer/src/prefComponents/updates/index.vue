<template>
  <div class="pref-updates">
    <p class="category-summary">
      {{ t('preferences.updates.description') }}
    </p>

    <section class="info-panel">
      <dl class="info-list">
        <div class="info-row">
          <dt>{{ t('preferences.updates.currentVersion') }}</dt>
          <dd>{{ appVersion }}</dd>
        </div>
        <div class="info-row">
          <dt>{{ t('preferences.updates.channelStatus') }}</dt>
          <dd>{{ t('preferences.updates.notConfigured') }}</dd>
        </div>
        <div class="info-row">
          <dt>{{ t('preferences.updates.networkMode') }}</dt>
          <dd>{{ t('preferences.updates.offlineFirst') }}</dd>
        </div>
      </dl>
    </section>

    <setting-note class="updates-note">
      {{ t('preferences.updates.stageNotice') }}
    </setting-note>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import SettingNote from '../common/settingNote.vue'

const { t } = useI18n()
const appVersion = window.electron?.process?.env?.MARKTEXT_VERSION_STRING
  ?? window.electron?.process?.env?.MARKTEXT_VERSION
  ?? '—'
</script>

<style scoped>
.category-summary {
  margin: 8px 0 20px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--editorColor80);
}
.info-panel {
  border: 1px solid var(--editorColor10);
  border-radius: 6px;
  padding: 4px 16px;
}
.info-list {
  margin: 0;
}
.info-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 12px 0;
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
.updates-note {
  margin-top: 16px;
}
</style>
