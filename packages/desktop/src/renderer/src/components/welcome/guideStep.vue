<template>
  <div class="welcome-guide">
    <h3>{{ t('welcome.guide.title') }}</h3>
    <el-button
      type="primary"
      plain
      data-action="welcome-demo"
      @click="emit('demo')"
    >
      {{ t('welcome.guide.demo') }}
    </el-button>

    <table>
      <caption>{{ t('welcome.guide.syntax') }}</caption>
      <tbody>
        <tr
          v-for="item of syntax"
          :key="item.name"
        >
          <th scope="row">
            {{ item.name }}
          </th>
          <td>
            <code v-if="item.code">{{ item.code }}</code>
            <small v-if="item.note">{{ item.note }}</small>
          </td>
        </tr>
      </tbody>
    </table>

    <table>
      <caption>{{ t('welcome.guide.shortcuts') }}</caption>
      <tbody>
        <tr
          v-for="item of shortcuts"
          :key="item.name"
        >
          <th scope="row">
            {{ item.name }}
          </th>
          <td>
            <kbd v-if="item.key">{{ item.key }}</kbd>
            <small v-if="item.note">{{ item.note }}</small>
          </td>
        </tr>
      </tbody>
    </table>

    <p class="customize">
      {{ t('welcome.guide.customize') }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useCommandCenterStore } from '@/store/commandCenter'

const emit = defineEmits<{ demo: [] }>()
const { t } = useI18n()
const commandCenter = useCommandCenterStore()

// Only syntax the engine supports; samples are Markdown, so they are not translated.
const syntax = computed(() => [
  { name: t('welcome.guide.headings'), code: '# Title\n## Section' },
  { name: t('welcome.guide.emphasis'), code: '**bold** *italic*' },
  { name: t('welcome.guide.lists'), code: '- item\n1. item' },
  { name: t('welcome.guide.tasks'), code: '- [ ] open\n- [x] done' },
  { name: t('welcome.guide.tables'), code: '| Name | Value |\n| ---- | ----- |' },
  { name: t('welcome.guide.links'), code: '[text](https://example.com)' },
  { name: t('welcome.guide.quotes'), code: '> quote' },
  { name: t('welcome.guide.code'), code: '```js\nconst total = 1\n```' },
  { name: t('welcome.guide.highlighting'), note: t('welcome.guide.highlightingNote') },
  { name: 'GitHub Alerts', code: '> [!NOTE]\n> text', note: t('welcome.guide.alertsNote') },
  { name: t('welcome.guide.reports'), code: 'Status: PASS\nWARNING: disk', note: t('welcome.guide.reportsNote') },
  { name: t('welcome.guide.insert'), code: '/', note: t('welcome.guide.insertNote') }
])

// Bindings are read live because the user can change them.
const shortcuts = computed(() => {
  const key = (id: string): string => commandCenter.activeKeybindings[id] ?? ''
  return [
    { name: t('toolbar.read'), key: key('view.read-only-mode') },
    { name: t('toolbar.edit'), note: t('welcome.guide.editNote') },
    { name: t('toolbar.source'), key: key('view.source-code-mode') },
    { name: t('toolbar.copyAll'), key: key('edit.copy-all') },
    { name: t('welcome.guide.find'), key: key('edit.find') },
    { name: t('welcome.guide.palette'), key: key('view.command-palette') },
    { name: t('welcome.guide.print'), key: key('file.print'), note: t('welcome.guide.printNote') },
    { name: t('toolbar.settings'), key: key('file.preferences') }
  ]
})
</script>

<style scoped>
table {
  width: 100%;
  margin-top: 16px;
  border-collapse: collapse;
}
caption {
  margin-bottom: 4px;
  font-weight: 600;
  text-align: left;
}
th,
td {
  padding: 6px 8px 6px 0;
  border-bottom: 1px solid var(--editorColor10);
  text-align: left;
  vertical-align: top;
}
th {
  width: 34%;
  font-weight: 500;
}
code,
kbd {
  font: 12px 'DejaVu Sans Mono', Consolas, monospace;
  white-space: pre-wrap;
}
kbd {
  padding: 1px 6px;
  border: 1px solid var(--editorColor30);
  border-radius: 4px;
}
small {
  display: block;
  font-size: 12px;
  color: var(--editorColor80);
}
.customize {
  margin: 16px 0 0;
}
</style>
