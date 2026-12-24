<template>
  <el-popover
    v-model:visible="visible"
    trigger="click"
    placement="top-end"
    :width="300"
    :show-arrow="false"
    popper-class="navigation-popover"
    @after-enter="focusFirst"
  >
    <template #reference>
      <button
        ref="trigger"
        type="button"
        class="plain-button navigation-trigger"
        :title="t('navigation.title')"
        :aria-label="t('navigation.title')"
        aria-haspopup="dialog"
        :aria-expanded="visible"
        data-action="navigation-menu"
      >
        <el-icon><Guide /></el-icon>
      </button>
    </template>

    <div
      ref="panel"
      class="navigation-panel"
      role="dialog"
      :aria-label="t('navigation.title')"
      @keydown.esc.stop="close"
    >
      <div
        class="history"
        role="group"
        :aria-label="t('navigation.history')"
      >
        <button
          type="button"
          class="nav-button"
          data-action="navigate-back"
          :disabled="navigationStore.backDepth === 0"
          :title="t('navigation.back')"
          @click="navigationStore.goBack()"
        >
          <el-icon><ArrowLeft /></el-icon>
          <span>{{ t('navigation.back') }}</span>
        </button>
        <button
          type="button"
          class="nav-button"
          data-action="navigate-forward"
          :disabled="navigationStore.forwardDepth === 0"
          :title="t('navigation.forward')"
          @click="navigationStore.goForward()"
        >
          <el-icon><ArrowRight /></el-icon>
          <span>{{ t('navigation.forward') }}</span>
        </button>
      </div>

      <section class="bookmarks">
        <div class="section-heading">
          <span>{{ t('navigation.bookmarks') }}</span>
          <button
            type="button"
            class="plain-button icon-button add-bookmark"
            data-action="add-bookmark"
            :disabled="logAnalysisActive"
            :title="t('navigation.addBookmark')"
            :aria-label="t('navigation.addBookmark')"
            @click="addBookmark"
          >
            <el-icon><Plus /></el-icon>
          </button>
        </div>
        <p
          v-if="bookmarks.length === 0"
          class="empty"
          role="status"
        >
          {{ t('navigation.noBookmarks') }}
        </p>
        <div
          v-else
          class="bookmark-list"
          role="list"
        >
          <template
            v-for="bookmark of bookmarks"
            :key="bookmark.id"
          >
            <div
              v-if="editingId === bookmark.id"
              class="bookmark-row"
              role="listitem"
            >
              <input
                ref="editInput"
                v-model="editName"
                class="bookmark-input"
                type="text"
                :aria-label="t('navigation.renameBookmark')"
                @keydown.enter.prevent="commitRename"
                @keydown.esc.prevent.stop="cancelRename"
                @blur="commitRename"
              >
            </div>
            <div
              v-else
              class="bookmark-row"
              role="listitem"
            >
              <button
                type="button"
                class="plain-button bookmark-jump"
                :title="bookmark.name"
                data-action="jump-bookmark"
                @click="jumpToBookmark(bookmark)"
              >
                {{ bookmark.name }}
              </button>
              <button
                type="button"
                class="plain-button icon-button"
                data-action="rename-bookmark"
                :title="t('navigation.renameBookmark')"
                :aria-label="t('navigation.renameBookmark')"
                @click="startRename(bookmark)"
              >
                <el-icon><EditPen /></el-icon>
              </button>
              <button
                type="button"
                class="plain-button icon-button"
                data-action="remove-bookmark"
                :title="t('navigation.removeBookmark')"
                :aria-label="t('navigation.removeBookmark')"
                @click="removeBookmark(bookmark.id)"
              >
                <el-icon><Close /></el-icon>
              </button>
            </div>
          </template>
        </div>
      </section>

      <div class="actions">
        <button
          type="button"
          class="plain-button action"
          data-action="go-to-line"
          @click="openGoToLine"
        >
          <el-icon><Position /></el-icon>
          <span>{{ t('navigation.goToLine') }}</span>
        </button>
        <button
          type="button"
          class="plain-button action"
          data-action="search-open-documents"
          @click="openOpenDocumentSearch"
        >
          <el-icon><Search /></el-icon>
          <span>{{ t('navigation.searchOpenDocuments') }}</span>
        </button>
      </div>
    </div>
  </el-popover>
</template>

<script setup lang="ts">
/** Compact navigation: history, personal bookmarks and jump entries, sharing the existing popover style. */
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { storeToRefs } from 'pinia'
import {
  ArrowLeft,
  ArrowRight,
  Close,
  EditPen,
  Guide,
  Plus,
  Position,
  Search
} from '@element-plus/icons-vue'
import bus from '@/bus'
import notice from '@/services/notification'
import { useLayoutStore } from '@/store/layout'
import { useNavigationStore } from '@/store/navigation'
import { useLogAnalysisStore } from '@/store/logAnalysis'
import type { Bookmark } from '@/services/bookmarks'

const { t } = useI18n()
const navigationStore = useNavigationStore()
const { isActive: logAnalysisActive } = storeToRefs(useLogAnalysisStore())
const layoutStore = useLayoutStore()

const visible = ref(false)
const trigger = ref<HTMLButtonElement | null>(null)
const panel = ref<HTMLDivElement | null>(null)
const editInput = ref<HTMLInputElement | null>(null)
const editingId = ref<string | null>(null)
const editName = ref('')

const bookmarks = computed<Bookmark[]>(() => navigationStore.currentBookmarks())

const close = (): void => {
  visible.value = false
  trigger.value?.focus()
}

const focusFirst = (): void => {
  const target = panel.value?.querySelector<HTMLButtonElement>('button:not(:disabled)')
  target?.focus()
}

const addBookmark = (): void => {
  const bookmark = navigationStore.addBookmarkHere()
  if (!bookmark) {
    void notice.notify({
      title: t('navigation.bookmarks'),
      message: t('navigation.bookmarkFailed'),
      type: 'error',
      showConfirm: false,
      time: 3000
    })
  }
}

const jumpToBookmark = (bookmark: Bookmark): void => {
  navigationStore.jumpToBookmark(bookmark)
  visible.value = false
}

const startRename = (bookmark: Bookmark): void => {
  editingId.value = bookmark.id
  editName.value = bookmark.name
  void nextTick().then(() => {
    editInput.value?.focus()
    editInput.value?.select()
  })
}

const cancelRename = (): void => {
  editingId.value = null
}

const commitRename = (): void => {
  const id = editingId.value
  if (!id) return
  const name = editName.value.trim()
  editingId.value = null
  if (name) navigationStore.renameBookmark(id, name)
}

const removeBookmark = (id: string): void => {
  if (editingId.value === id) cancelRename()
  navigationStore.removeBookmark(id)
}

const openGoToLine = (): void => {
  visible.value = false
  bus.emit('open-go-to-line')
}

const openOpenDocumentSearch = (): void => {
  visible.value = false
  layoutStore.SET_SEARCH_SCOPE('openDocuments')
  layoutStore.SET_LAYOUT({ showSideBar: true, rightColumn: 'search' })
  bus.emit('open-document-search')
}
</script>

<style scoped>
.navigation-trigger {
  height: 20px;
  padding: 0 6px;
  border-radius: 4px;
  color: inherit;
  font: inherit;
}
.navigation-trigger:hover {
  background: var(--floatHoverColor);
}
.navigation-panel {
  display: flex;
  flex-direction: column;
  gap: var(--mc-space-2, 8px);
  color: var(--editorColor);
}
.history {
  display: flex;
  gap: var(--mc-space-2, 8px);
}
.nav-button {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 28px;
  padding: 2px 8px;
  border: 1px solid var(--editorColor10);
  border-radius: 6px;
  color: inherit;
  font: inherit;
}
.nav-button:hover:not(:disabled) {
  background: var(--floatHoverColor);
}
.nav-button:disabled {
  opacity: 0.4;
}
.section-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 600;
}
.add-bookmark {
  margin-left: auto;
}
.icon-button {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  border-radius: 4px;
  color: var(--editorColor80);
}
.icon-button:hover {
  background: var(--floatHoverColor);
  color: var(--editorColor);
}
.bookmark-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-height: 176px;
  overflow-y: auto;
}
.bookmark-row {
  display: flex;
  align-items: center;
  gap: 2px;
  min-width: 0;
}
.bookmark-jump {
  flex: 1;
  min-width: 0;
  min-height: 26px;
  padding: 2px 6px;
  overflow: hidden;
  color: inherit;
  font: inherit;
  text-align: left;
  text-overflow: ellipsis;
  white-space: nowrap;
  border-radius: 4px;
}
.bookmark-jump:hover {
  background: var(--floatHoverColor);
}
.bookmark-input {
  flex: 1;
  min-width: 0;
  height: 28px;
  padding: 0 6px;
  border: 1px solid var(--floatBorderColor);
  border-radius: 4px;
  outline: none;
  background: var(--inputBgColor);
  color: var(--editorColor);
  font: inherit;
}
.bookmark-input:focus {
  border-color: var(--mc-ui-accent, var(--themeColor));
}
.empty {
  margin: 0;
  padding: 4px 0;
  color: var(--editorColor80);
  font-size: 12px;
}
.actions {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding-top: var(--mc-space-2, 8px);
  border-top: 1px solid var(--editorColor10);
}
.action {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
  padding: 4px 6px;
  border-radius: 6px;
  color: inherit;
  font: inherit;
  text-align: left;
}
.action:hover {
  background: var(--floatHoverColor);
}
.navigation-panel button:focus-visible,
.bookmark-input:focus-visible {
  outline: 2px solid var(--mc-ui-accent, var(--themeColor));
  outline-offset: 1px;
}
</style>

<style>
.navigation-popover.el-popover.el-popper {
  padding: 12px;
  border: 1px solid var(--floatBorderColor);
  border-radius: 10px;
  background: var(--floatBgColor);
  box-shadow: var(--floatShadow);
  color: var(--editorColor);
}
</style>
