<template>
  <div class="mc-about">
    <header class="mc-about-identity">
      <img
        class="mc-about-logo"
        :src="appLogo"
        alt=""
      >
      <div>
        <h3 class="mc-about-name">
          Markdown Core
        </h3>
        <p class="mc-about-version">
          {{ t('about.versionLabel', { version }) }}
        </p>
        <p class="mc-about-description">
          {{ t('about.description') }}
        </p>
      </div>
    </header>

    <section class="mc-about-owner">
      <p class="mc-about-owner-name">
        Lucas Sehnem
      </p>
      <p class="mc-about-owner-role">
        {{ t('about.owner') }}
      </p>
    </section>

    <dl class="mc-about-facts">
      <dt>GitHub</dt>
      <dd>
        <a
          :href="DEVELOPER_URL"
          @click.prevent="open(DEVELOPER_URL)"
        >{{ DEVELOPER_URL }}</a>
      </dd>
      <dt>{{ t('about.repository') }}</dt>
      <dd>
        <a
          :href="REPOSITORY_URL"
          @click.prevent="open(REPOSITORY_URL)"
        >{{ REPOSITORY_URL }}</a>
      </dd>
      <dt>{{ t('about.license') }}</dt>
      <dd>
        <a
          :href="LICENSE_URL"
          @click.prevent="open(LICENSE_URL)"
        >MIT</a>
      </dd>
    </dl>

    <p
      v-if="runtime"
      class="mc-about-runtime"
    >
      {{ runtime }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import appLogo from '@/assets/images/logo.png'

const DEVELOPER_URL = 'https://github.com/rsehenth'
const REPOSITORY_URL = 'https://github.com/rsehenth/markdown-core'
const LICENSE_URL = `${REPOSITORY_URL}/blob/main/LICENSE`

const { t } = useI18n()
const version = window.electron?.process?.env?.MARKDOWN_CORE_VERSION ?? '—'
const versions: Record<string, string | undefined> = window.electron?.process?.versions ?? {}
const runtime = [
  ['Electron', versions.electron],
  ['Chromium', versions.chrome],
  ['Node.js', versions.node]
]
  .filter(([, value]) => value)
  .map((pair) => pair.join(' '))
  .join(' · ')

const open = (url: string): void => {
  void window.electron.ipcRenderer.invoke('mt::shell::open-external', url)
}
</script>

<style scoped>
.mc-about {
  color: var(--editorColor);
  font-size: 13px;
  line-height: 1.5;
}
.mc-about p {
  margin: 0;
}
.mc-about a {
  color: var(--mc-ui-accent, var(--themeColor));
  text-underline-offset: 3px;
  overflow-wrap: anywhere;
}
.mc-about a:focus-visible {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: 2px;
}
.mc-about-identity {
  display: flex;
  align-items: center;
  gap: 16px;
}
.mc-about-logo {
  width: 64px;
  height: 64px;
  flex-shrink: 0;
}
.mc-about-name {
  margin: 0;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.02em;
}
.mc-about-version {
  font-variant-numeric: tabular-nums;
  font-weight: 600;
}
.mc-about-description {
  color: var(--editorColor80);
}
.mc-about-owner {
  margin-top: 20px;
  padding: 12px 16px;
  border: 1px solid var(--editorColor10);
  border-radius: 10px;
  background: var(--themeColor10);
}
.mc-about-owner-name {
  font-size: 17px;
  font-weight: 650;
}
.mc-about-owner-role {
  color: var(--editorColor80);
}
.mc-about-facts {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 6px 16px;
  margin: 16px 0 0;
}
.mc-about-facts dt {
  color: var(--editorColor80);
}
.mc-about-facts dd {
  margin: 0;
}
.mc-about-runtime {
  margin-top: 16px !important;
  padding-top: 12px;
  border-top: 1px solid var(--editorColor10);
  font-size: 12px;
  color: var(--editorColor80);
  font-variant-numeric: tabular-nums;
}
</style>
