<template>
  <div class="pref-about">
    <section class="about-header">
      <img
        class="about-logo"
        :src="appLogo"
        alt=""
      >
      <div class="about-identity">
        <h5 class="about-name">
          Markdown Core
        </h5>
        <p class="about-description">
          {{ t('about.description') }}
        </p>
      </div>
    </section>

    <section class="info-panel">
      <dl class="info-list">
        <div class="info-row">
          <dt>{{ t('preferences.about.developer') }}</dt>
          <dd>Lucas Sehnem</dd>
        </div>
        <div class="info-row">
          <dt>{{ t('preferences.about.version') }}</dt>
          <dd>{{ appVersion }}</dd>
        </div>
        <div
          v-if="versions.electron"
          class="info-row"
        >
          <dt>Electron</dt>
          <dd>{{ versions.electron }}</dd>
        </div>
        <div
          v-if="versions.chrome"
          class="info-row"
        >
          <dt>Chromium</dt>
          <dd>{{ versions.chrome }}</dd>
        </div>
        <div
          v-if="versions.node"
          class="info-row"
        >
          <dt>Node.js</dt>
          <dd>{{ versions.node }}</dd>
        </div>
        <div class="info-row">
          <dt>{{ t('preferences.about.license') }}</dt>
          <dd>MIT</dd>
        </div>
      </dl>
    </section>

    <div class="about-links">
      <el-button
        size="small"
        @click="openDeveloper"
      >
        GitHub: rsehenth
      </el-button>
      <el-button
        size="small"
        @click="openRepository"
      >
        {{ t('preferences.about.repository') }}
      </el-button>
    </div>

    <div class="about-attribution">
      <p>{{ copyright }}</p>
      <p>{{ t('about.copyrightContributors') }}</p>
      <p>{{ t('about.basedOn') }}</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import appLogo from '@/assets/images/logo.png'

const { t } = useI18n()
const appVersion = window.electron?.process?.env?.MARKDOWN_CORE_VERSION_STRING
  ?? window.electron?.process?.env?.MARKDOWN_CORE_VERSION
  ?? '—'
const versions: Record<string, string | undefined> = window.electron?.process?.versions ?? {}
const copyright = t('about.copyright', { year: new Date().getFullYear() })

const openDeveloper = (): void => {
  void window.electron.ipcRenderer.invoke('mt::shell::open-external', 'https://github.com/rsehenth')
}

const openRepository = (): void => {
  void window.electron.ipcRenderer.invoke(
    'mt::shell::open-external',
    'https://github.com/rsehenth/markdown-core'
  )
}
</script>

<style scoped>
.about-header {
  display: flex;
  align-items: center;
  gap: 16px;
  margin: 12px 0 24px;
}
.about-logo {
  width: 56px;
  height: 56px;
  flex-shrink: 0;
}
.about-identity {
  min-width: 0;
}
.about-name {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: var(--editorColor);
}
.about-description {
  margin: 4px 0 0;
  font-size: 13px;
  color: var(--editorColor80);
}
.info-panel {
  border: 1px solid var(--editorColor10);
  border-radius: 6px;
  padding: 2px 16px;
}
.info-list {
  margin: 0;
}
.info-row {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 11px 0;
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
  font-variant-numeric: tabular-nums;
}
.about-links {
  margin-top: 18px;
}
.about-attribution {
  margin-top: 22px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--editorColor50);
}
.about-attribution p {
  margin: 4px 0;
}
</style>
