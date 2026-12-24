<template>
  <aside
    id="format-panel"
    class="format-panel"
    :aria-label="t('formatPanel.title')"
    @keydown.esc="focusEditor"
  >
    <header class="panel-header">
      <span>{{ t('formatPanel.title') }}</span>
      <icon-tooltip
        :content="t('formatPanel.hide')"
        placement="left"
      >
        <button
          type="button"
          class="plain-button close"
          data-action="hide-format-panel"
          :aria-label="t('formatPanel.hide')"
          aria-controls="format-panel"
          @mousedown.prevent
          @click="hide"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            aria-hidden="true"
          >
            <path d="m13 6 6 6-6 6M6 6l6 6-6 6" />
          </svg>
        </button>
      </icon-tooltip>
    </header>
    <p
      v-if="view !== 'edit'"
      id="format-panel-blocked"
      class="note"
      role="status"
    >
      {{ t(`formatPanel.blocked.${view}`) }}
    </p>
    <section
      v-for="group of groups"
      :key="group.key"
      role="group"
      :aria-labelledby="`format-panel-${group.key}`"
    >
      <h2 :id="`format-panel-${group.key}`">
        {{ t(`formatPanel.${group.key}`) }}
      </h2>
      <div
        v-for="(row, index) of group.rows"
        :key="index"
        class="row"
      >
        <icon-tooltip
          v-for="action of row"
          :key="action.type"
          :content="tooltip(action)"
          placement="left"
        >
          <!-- The wrapper keeps the tooltip working while the button is disabled. -->
          <span class="cell">
            <button
              type="button"
              class="plain-button action"
              :data-format="action.type"
              :aria-label="t(action.label)"
              :aria-describedby="action.event ? undefined : 'format-panel-align'"
              :aria-pressed="action.event ? !!states[action.type]?.active : undefined"
              :disabled="view !== 'edit' || !action.event || states[action.type]?.available === false"
              @mousedown.prevent
              @click="run(action)"
              @keydown.enter.prevent="pressed = action.type"
              @keyup.enter="release(action)"
            >
              <i
                class="icon"
                :style="{ '--icon': `url('${action.icon}')` }"
                aria-hidden="true"
              />
            </button>
          </span>
        </icon-tooltip>
      </div>
      <p
        v-if="group.key === 'paragraph'"
        id="format-panel-align"
        class="note"
      >
        {{ t('formatPanel.alignment') }}
      </p>
    </section>
    <section
      role="group"
      aria-labelledby="format-panel-appearance"
    >
      <h2 id="format-panel-appearance">
        {{ t('formatPanel.appearance') }}
      </h2>
      <view-option-fields
        ref="fields"
        extended
        :formatted="view === 'edit' || view === 'readOnly'"
      />
    </section>
  </aside>
</template>

<script setup lang="ts">
/**
 * Formatting side panel. Editing goes through the same bus events as the
 * application menu; appearance controls write the existing preferences.
 */
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { getDocumentFormat } from 'common/filesystem/fileFormats'
import bus from '@/bus'
import IconTooltip from '@/components/iconTooltip/index.vue'
import ViewOptionFields from '@/components/statusBar/viewOptionFields.vue'
import { useEditorStore } from '@/store/editor'
import { useLayoutStore } from '@/store/layout'
import { actionState, type ActionState } from './actionState'
import { usePreferencesStore } from '@/store/preferences'

import alignCenterIcon from '@muyajs/core/assets/icons/align_center/2.png'
import alignLeftIcon from '@muyajs/core/assets/icons/align_left/2.png'
import alignRightIcon from '@muyajs/core/assets/icons/align_right/2.png'
import bulletListIcon from '@muyajs/core/assets/icons/bullet_list/2.png'
import codeBlockIcon from '@muyajs/core/assets/icons/code/2.png'
import frontMatterIcon from '@muyajs/core/assets/icons/front_matter/2.png'
import heading1Icon from '@muyajs/core/assets/icons/heading_1/2.png'
import heading2Icon from '@muyajs/core/assets/icons/heading_2/2.png'
import heading3Icon from '@muyajs/core/assets/icons/heading_3/2.png'
import heading4Icon from '@muyajs/core/assets/icons/heading_4/2.png'
import heading5Icon from '@muyajs/core/assets/icons/heading_5/2.png'
import heading6Icon from '@muyajs/core/assets/icons/heading_6/2.png'
import emphasisIcon from '@muyajs/core/assets/icons/format_emphasis/2.png'
import imageIcon from '@muyajs/core/assets/icons/format_image/2.png'
import linkIcon from '@muyajs/core/assets/icons/format_link/2.png'
import strikeIcon from '@muyajs/core/assets/icons/format_strike/2.png'
import strongIcon from '@muyajs/core/assets/icons/format_strong/2.png'
import underlineIcon from '@muyajs/core/assets/icons/format_underline/2.png'
import hrIcon from '@muyajs/core/assets/icons/horizontal_line/2.png'
import htmlIcon from '@muyajs/core/assets/icons/html/2.png'
import mathIcon from '@muyajs/core/assets/icons/math/2.png'
import tableIcon from '@muyajs/core/assets/icons/new_table/2.png'
import orderListIcon from '@muyajs/core/assets/icons/order_list/2.png'
import quoteIcon from '@muyajs/core/assets/icons/quote_block/2.png'
import taskListIcon from '@muyajs/core/assets/icons/todolist/2.png'

interface Action {
  type: string
  label: string
  icon: string
  // Absent when Markdown has no way to store the format.
  event?: 'format' | 'paragraph'
}

const inline = (type: string, label: string, icon: string): Action => ({
  type,
  label: `menu.format.${label}`,
  icon,
  event: 'format'
})
const block = (type: string, label: string, icon: string): Action => ({
  type,
  label: `menu.paragraph.${label}`,
  icon,
  event: 'paragraph'
})

const groups: { key: 'text' | 'paragraph' | 'insert'; rows: Action[][] }[] = [
  {
    key: 'text',
    rows: [
      [
        inline('strong', 'bold', strongIcon),
        inline('em', 'italic', emphasisIcon),
        inline('u', 'underline', underlineIcon),
        inline('del', 'strikethrough', strikeIcon),
        // The braces glyph; the code fences button shares it in the Insert group.
        inline('inline_code', 'inlineCode', codeBlockIcon),
        inline('link', 'hyperlink', linkIcon)
      ],
      [heading1Icon, heading2Icon, heading3Icon, heading4Icon, heading5Icon, heading6Icon].map(
        (icon, i) => block(`heading ${i + 1}`, `heading${i + 1}`, icon)
      )
    ]
  },
  {
    key: 'paragraph',
    rows: [
      [
        block('ul-bullet', 'bulletList', bulletListIcon),
        block('ol-bullet', 'orderedList', orderListIcon),
        block('ul-task', 'taskList', taskListIcon),
        block('blockquote', 'quoteBlock', quoteIcon)
      ],
      [
        { type: 'align-left', label: 'formatPanel.alignLeft', icon: alignLeftIcon },
        { type: 'align-center', label: 'formatPanel.alignCenter', icon: alignCenterIcon },
        { type: 'align-right', label: 'formatPanel.alignRight', icon: alignRightIcon }
      ]
    ]
  },
  {
    key: 'insert',
    rows: [
      [
        block('table', 'table', tableIcon),
        block('pre', 'codeFences', codeBlockIcon),
        block('hr', 'horizontalRule', hrIcon),
        inline('image', 'image', imageIcon),
        block('mathblock', 'mathBlock', mathIcon),
        block('html', 'htmlBlock', htmlIcon)
      ],
      [block('front-matter', 'frontMatter', frontMatterIcon)]
    ]
  }
]

const { t } = useI18n()
const editorStore = useEditorStore()
const preferencesStore = usePreferencesStore()
const layoutStore = useLayoutStore()

// `detail` is 0 for a keyboard activation: hand focus to the button that reopens the panel.
const hide = (event: MouseEvent): void => {
  layoutStore.TOGGLE_FORMAT_PANEL()
  if (event.detail === 0)
    document.querySelector<HTMLElement>('[data-action="format-panel"]')?.focus()
}

// Read-only wins over source mode: reading always shows the formatted view.
const view = computed(() => {
  const file = editorStore.currentFile
  const path = file?.pathname || file?.filename || ''
  if (!getDocumentFormat(path).usesMarkdownEngine) return 'plainText'
  if (file?.readOnly) return 'readOnly'
  return preferencesStore.sourceCode ? 'source' : 'edit'
})

// Only the formatted view has a caret the engine reports on.
const states = computed<Record<string, ActionState>>(() => {
  if (view.value !== 'edit') return {}
  const { selectionMenu, selectionFormats } = editorStore
  return Object.fromEntries(
    groups
      .flatMap((group) => group.rows.flat())
      .flatMap(({ event, type }) =>
        event ? [[type, actionState({ event, type }, selectionMenu, selectionFormats)]] : []
      )
  )
})

const tooltip = ({ type, label }: Action): string =>
  states.value[type]?.available === false
    ? t('formatPanel.unavailableHere', { name: t(label) })
    : t(label)

const run = ({ event, type }: Action): void => {
  if (event) bus.emit(event, type)
}

// A native Enter clicks on keydown: the engine then takes focus and receives the keyup,
// which strands its floating toolbar in the window corner. So act on the keyup here,
// and only for a press that started on the same button.
let pressed = ''
const release = (action: Action): void => {
  if (pressed === action.type) run(action)
  pressed = ''
}

const focusEditor = (): void => {
  if (view.value === 'edit' || view.value === 'readOnly') bus.emit('editor-focus')
  else document.querySelector<HTMLTextAreaElement>('.source-code textarea')?.focus()
}

const fields = ref<InstanceType<typeof ViewOptionFields> | null>(null)
onMounted(() => void fields.value?.loadFonts())
</script>

<style scoped>
.format-panel {
  width: 240px;
  max-width: 100%;
  box-sizing: border-box;
  overflow: hidden auto;
  padding: var(--mc-space-3);
  border-left: 1px solid var(--editorColor10);
  background: var(--editorBgColor);
  color: var(--editorColor);
  font-family: var(--mc-font-ui);
  font-size: 12px;
  user-select: none;
}
section + section {
  margin-top: var(--mc-space-3);
  padding-top: var(--mc-space-3);
  border-top: 1px solid var(--editorColor10);
}
h2 {
  margin: 0 0 var(--mc-space-2);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
}
.row {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: var(--mc-space-1);
}
.row + .row {
  margin-top: var(--mc-space-1);
}
.action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 30px;
  padding: 0;
  border-radius: var(--mc-radius);
  color: var(--editorColor);
}
.action:hover:not(:disabled) {
  background: var(--editorColor10);
}
.action[aria-pressed='true'],
.action[aria-pressed='true']:hover:not(:disabled) {
  background: var(--themeColor20);
}
.action:focus-visible {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: -2px;
}
.action:disabled {
  opacity: 0.35;
  cursor: default;
}
/* A block the caret is in stays marked even when its button cannot act. */
.action:disabled[aria-pressed='true'] {
  opacity: 0.65;
}
.cell {
  display: block;
  min-width: 0;
}
/* The engine's PNG glyphs are used as masks so they follow the theme ink. */
.icon {
  width: 18px;
  height: 18px;
  background: currentColor;
  mask: var(--icon) center / contain no-repeat;
}
.note {
  margin: 0;
  line-height: 1.45;
  color: var(--editorColor80);
}
.panel-header + .note {
  margin-bottom: var(--mc-space-3);
}
/* Stays in reach while the panel scrolls, so it can always be put away. */
.panel-header {
  position: sticky;
  top: calc(-1 * var(--mc-space-3));
  z-index: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: calc(-1 * var(--mc-space-3)) calc(-1 * var(--mc-space-3)) var(--mc-space-3);
  padding: var(--mc-space-1) var(--mc-space-2) var(--mc-space-1) var(--mc-space-3);
  border-bottom: 1px solid var(--editorColor10);
  background: inherit;
  font-weight: 600;
}
.close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: var(--mc-radius);
  color: var(--editorColor);
}
.close:hover {
  background: var(--editorColor10);
}
.close:focus-visible {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: -2px;
}
.close svg {
  width: 16px;
  height: 16px;
}
.row + .note {
  margin-top: var(--mc-space-2);
}
.format-panel :deep(.field) {
  flex-direction: column;
  align-items: stretch;
  gap: var(--mc-space-1);
}
.format-panel :deep(.field .el-select),
.format-panel :deep(.field .el-input-number) {
  width: 100%;
}
.format-panel :deep(.pref-setting-row) {
  grid-template-columns: minmax(0, 1fr);
  gap: var(--mc-space-1);
  margin: 0;
  font-size: 12px;
}
.format-panel :deep(.pref-setting-name) {
  min-height: 0;
}
/* The global input fill reads as a disabled field at this size. */
.format-panel :deep(input.el-input__inner) {
  border: 0;
  background: transparent;
  font-size: 12px;
}
/* Element Plus resolves its step-button dividers at :root, out of reach of local variables. */
.format-panel :deep(.el-input-number__decrease),
.format-panel :deep(.el-input-number__increase) {
  border-color: var(--editorColor10);
}
.format-panel :deep(.el-checkbox__label) {
  font-size: 12px;
  font-weight: 400;
}
</style>
