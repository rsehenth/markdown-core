<template>
  <div class="pref-privacy">
    <p class="category-summary">
      {{ t('preferences.privacy.description') }}
    </p>

    <compound>
      <template #head>
        <h6 class="title">
          {{ t('preferences.privacy.networkTitle') }}
        </h6>
      </template>
      <template #children>
        <bool
          id="setting-remoteImagesEnabled"
          :description="preferenceLabel('remoteImagesEnabled')"
          :bool="remoteImagesEnabled"
          :on-change="(value) => onSelectChange('remoteImagesEnabled', value)"
        />
        <bool
          id="setting-plantumlOnlineEnabled"
          :description="preferenceLabel('plantumlOnlineEnabled')"
          :bool="plantumlOnlineEnabled"
          :on-change="(value) => onSelectChange('plantumlOnlineEnabled', value)"
        />
        <text-box
          id="setting-plantumlServer"
          :description="preferenceLabel('plantumlServer')"
          :input="plantumlServer"
          :on-change="(value) => onSelectChange('plantumlServer', value)"
          :default-value="'https://www.plantuml.com/plantuml'"
        />
      </template>
    </compound>

    <compound>
      <template #head>
        <h6 class="title">
          {{ t('preferences.privacy.localPostureTitle') }}
        </h6>
      </template>
      <template #children>
        <dl class="posture-list">
          <div class="posture-row">
            <dt>{{ t('preferences.privacy.posture.isolation') }}</dt>
            <dd>{{ t('preferences.privacy.posture.enabled') }}</dd>
          </div>
          <div class="posture-row">
            <dt>{{ t('preferences.privacy.posture.permissions') }}</dt>
            <dd>{{ t('preferences.privacy.posture.deniedByDefault') }}</dd>
          </div>
          <div class="posture-row">
            <dt>{{ t('preferences.privacy.posture.recovery') }}</dt>
            <dd>{{ t('preferences.privacy.posture.localOnly') }}</dd>
          </div>
          <div class="posture-row">
            <dt>{{ t('preferences.privacy.posture.telemetry') }}</dt>
            <dd>{{ t('preferences.privacy.posture.none') }}</dd>
          </div>
        </dl>
      </template>
    </compound>
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { useI18n } from 'vue-i18n'
import { usePreferencesStore, type PreferencesState } from '@/store/preferences'
import { preferenceLabel } from '../registry'
import Compound from '../common/compound/index.vue'
import Bool from '../common/bool/index.vue'
import TextBox from '../common/textBox/index.vue'

const { t } = useI18n()
const preferenceStore = usePreferencesStore()
const { remoteImagesEnabled, plantumlOnlineEnabled, plantumlServer } = storeToRefs(preferenceStore)

const onSelectChange = (type: keyof PreferencesState, value: unknown): void => {
  preferenceStore.SET_SINGLE_PREFERENCE({ type, value })
}
</script>

<style scoped>
.category-summary {
  margin: 8px 0 8px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--editorColor80);
}
.posture-list {
  margin: 8px 0 0;
  border: 1px solid var(--editorColor10);
  border-radius: 6px;
  padding: 2px 16px;
}
.posture-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 11px 0;
  border-bottom: 1px solid var(--editorColor10);
  font-size: 13px;
}
.posture-row:last-child {
  border-bottom: none;
}
.posture-row dt {
  color: var(--editorColor80);
}
.posture-row dd {
  margin: 0;
  font-weight: 500;
  color: var(--editorColor);
}
</style>
