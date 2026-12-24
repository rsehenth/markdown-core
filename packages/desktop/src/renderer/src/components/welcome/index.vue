<template>
  <el-dialog
    v-model="visible"
    class="mc-dialog welcome-dialog"
    :title="t('welcome.title')"
    :show-close="false"
    :close-on-click-modal="false"
    width="min(820px, calc(100vw - 32px))"
    align-center
    @opened="primary?.$el.focus()"
    @close="dismiss"
    @closed="emit('closed')"
  >
    <div class="welcome-layout">
      <nav :aria-label="t('welcome.stepsLabel')">
        <ol class="welcome-steps">
          <li
            v-for="(item, index) of steps"
            :key="item.id"
          >
            <button
              type="button"
              class="plain-button welcome-step"
              :data-step="item.id"
              :aria-current="index === current ? 'step' : undefined"
              @click="go(index)"
            >
              <span
                class="welcome-marker"
                aria-hidden="true"
              />
              {{ item.label }}
            </button>
          </li>
        </ol>
      </nav>

      <section
        ref="panel"
        class="welcome-panel"
        :aria-label="steps[current].label"
        tabindex="0"
      >
        <div
          v-if="step === 'news'"
          class="welcome-done"
        >
          <h3>{{ t('welcome.news.title', { version: offer.version }) }}</h3>
          <p><strong>{{ t('welcome.news.edition') }}</strong></p>
          <ul class="welcome-points">
            <li>{{ t('welcome.news.workspace') }}</li>
            <li>{{ t('welcome.news.reading') }}</li>
            <li>{{ t('welcome.news.logs') }}</li>
          </ul>
        </div>

        <div
          v-else-if="step === 'welcome'"
          class="welcome-intro"
        >
          <div class="welcome-identity">
            <img
              :src="appLogo"
              alt=""
            >
            <h3>Markdown Core</h3>
          </div>
          <p class="welcome-lead">
            {{ t('welcome.intro.lead') }}
          </p>
          <welcome-art />
          <ul class="welcome-points">
            <li>
              <strong>{{ t('welcome.intro.modesTitle') }}</strong>
              {{ t('welcome.intro.modes') }}
            </li>
            <li>
              <strong>{{ t('welcome.intro.technicalTitle') }}</strong>
              {{ t('welcome.intro.technical') }}
            </li>
            <li>
              <strong>{{ t('welcome.intro.offlineTitle') }}</strong>
              {{ t('welcome.intro.offline') }}
            </li>
          </ul>
        </div>

        <appearance-step v-else-if="step === 'appearance'" />
        <editor-step v-else-if="step === 'editor'" />
        <file-associations v-else-if="step === 'files'" />
        <guide-step
          v-else-if="step === 'guide'"
          @demo="openDemo"
        />

        <div
          v-else
          class="welcome-done"
        >
          <h3>{{ t('welcome.done.title') }}</h3>
          <p>{{ t('welcome.done.reopen') }}</p>
          <p>{{ t('welcome.done.network') }}</p>
        </div>
      </section>
    </div>

    <template #footer>
      <div class="welcome-footer">
        <el-button
          v-if="step !== 'done'"
          text
          data-action="welcome-skip"
          @click="visible = false"
        >
          {{ t('welcome.skip') }}
        </el-button>
        <span class="welcome-spacer" />
        <el-button
          v-if="current > 0"
          data-action="welcome-back"
          @click="go(current - 1)"
        >
          {{ t('welcome.back') }}
        </el-button>
        <el-button
          ref="primary"
          type="primary"
          data-action="welcome-next"
          @click="step === 'done' ? (visible = false) : go(current + 1)"
        >
          {{ primaryLabel }}
        </el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import appLogo from '@/assets/images/logo.png'
import FileAssociations from '@/prefComponents/fileAssociations/index.vue'
import { useEditorStore } from '@/store/editor'
import AppearanceStep from './appearanceStep.vue'
import EditorStep from './editorStep.vue'
import GuideStep from './guideStep.vue'
import WelcomeArt from './welcomeArt.vue'
import type { WelcomeOffer } from '@shared/types/ipc'
import welcomeDocument from 'common/welcome.md?raw'

const props = defineProps<{ offer: WelcomeOffer }>()
const emit = defineEmits<{ closed: [] }>()
const { t } = useI18n()
const editorStore = useEditorStore()

const visible = ref(false)
const current = ref(0)
const panel = ref<HTMLElement | null>(null)
const primary = ref<{ $el: HTMLElement } | null>(null)

const steps = computed(() => [
  ...(props.offer.update ? [{ id: 'news', label: t('welcome.steps.news') }] : []),
  { id: 'welcome', label: t('welcome.steps.welcome') },
  { id: 'appearance', label: t('welcome.steps.appearance') },
  { id: 'editor', label: t('welcome.steps.editor') },
  { id: 'files', label: t('welcome.steps.files') },
  { id: 'guide', label: t('welcome.steps.guide') },
  { id: 'done', label: t('welcome.steps.done') }
])
const step = computed(() => steps.value[current.value].id)
const primaryLabel = computed(() => {
  if (step.value === 'welcome') return t('welcome.setUp')
  return step.value === 'done' ? t('welcome.start') : t('welcome.next')
})

const go = (index: number): void => {
  current.value = index
  void nextTick(() => panel.value?.scrollTo(0, 0))
}

// Finish, skip and Escape all mean "not again until the next install or version".
const dismiss = (): void => {
  window.electron.ipcRenderer.send('mt::welcome-dismissed')
}

const openDemo = (): void => {
  editorStore.NEW_UNTITLED_TAB({ markdown: welcomeDocument })
  visible.value = false
}

// Opened after mount so the dialog transition and focus trap run.
onMounted(() => {
  visible.value = true
})
</script>

<style scoped>
.welcome-layout {
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: 24px;
  color: var(--editorColor);
}
.welcome-steps {
  margin: 0;
  padding: 0;
  list-style: none;
}
.welcome-step {
  display: flex;
  align-items: center;
  justify-content: flex-start;
  gap: 10px;
  width: 100%;
  padding: 8px;
  border-radius: var(--mc-radius);
  color: var(--editorColor80);
  font: 13px var(--mc-font-ui);
  text-align: left;
}
.welcome-step:hover {
  background: var(--editorColor10);
}
.welcome-step[aria-current='step'] {
  color: var(--editorColor);
  font-weight: 600;
  background: var(--themeColor10);
}
/* The diamond is the "core" of the logo mark. */
.welcome-marker {
  width: 8px;
  height: 8px;
  flex-shrink: 0;
  border: 1.5px solid var(--editorColor50);
  transform: rotate(45deg);
  transition: background-color var(--mc-transition), border-color var(--mc-transition);
}
.welcome-step[aria-current='step'] .welcome-marker {
  background: var(--mc-ui-accent, var(--themeColor));
  border-color: var(--mc-ui-accent, var(--themeColor));
}
.welcome-panel {
  height: min(470px, calc(100vh - 210px));
  overflow: auto;
  padding-right: 8px;
  font-size: 13px;
  line-height: 1.55;
}
.welcome-panel :deep(h3) {
  margin: 0 0 8px;
  font-size: 20px;
  font-weight: 650;
  letter-spacing: -0.02em;
  text-wrap: balance;
}
.welcome-panel :deep(:focus-visible),
.welcome-step:focus-visible,
.welcome-panel:focus-visible {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: -2px;
}
.welcome-identity {
  display: flex;
  align-items: center;
  gap: 12px;
}
.welcome-identity img {
  width: 44px;
  height: 44px;
}
.welcome-identity h3 {
  margin: 0 !important;
  font-size: 26px !important;
}
.welcome-lead {
  margin: 10px 0 0;
  font-size: 15px;
  max-width: 60ch;
}
.welcome-points {
  margin: 0;
  padding: 0;
  list-style: none;
}
.welcome-points li {
  padding: 8px 0;
  border-top: 1px solid var(--editorColor10);
  color: var(--editorColor80);
}
.welcome-points strong {
  display: block;
  color: var(--editorColor);
}
.welcome-footer {
  display: flex;
  align-items: center;
  gap: 8px;
}
.welcome-footer .el-button {
  margin: 0;
}
/* The default text-button grey is too faint on dark themes. */
.welcome-footer .el-button.is-text {
  color: var(--editorColor80);
}
.welcome-spacer {
  flex: 1;
}
@media (max-width: 640px) {
  .welcome-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
  }
  .welcome-steps {
    display: flex;
    overflow-x: auto;
    scrollbar-width: thin;
  }
  .welcome-step {
    white-space: nowrap;
  }
  .welcome-panel {
    height: min(440px, calc(100vh - 260px));
  }
}
@media (prefers-reduced-motion: reduce) {
  .welcome-marker {
    transition: none;
  }
}
</style>
