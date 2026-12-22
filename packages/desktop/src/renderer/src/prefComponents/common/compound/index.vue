<template>
  <section class="pref-compound-item">
    <div class="pref-compound-head">
      <slot name="head" />
    </div>
    <div class="pref-compound-body">
      <slot name="children" />
    </div>
    <setting-note v-if="notes">
      {{ notes }}
    </setting-note>
  </section>
</template>

<script setup lang="ts">
import SettingNote from '../settingNote.vue'

defineProps<{
  notes?: string
}>()
</script>

<style>
.pref-compound-item {
  font-size: 14px;
  user-select: none;
  margin: 22px 0;
  padding-bottom: 18px;
  border-bottom: 1px solid var(--editorColor10);
  color: var(--editorColor);

  &:last-child {
    border-bottom: none;
    padding-bottom: 0;
  }

  & .pref-compound-head h6.title {
    margin: 0 0 8px;
    padding-bottom: 2px;
    font-weight: 600;
    color: var(--editorColor);
  }

  & .pref-compound-body {
    padding: 0;
  }

  & .description {
    margin-bottom: 10px;
    & i {
      cursor: pointer;
      color: var(--iconColor);
    }
    & i:hover {
      color: var(--mc-ui-accent, var(--themeColor));
    }
  }
}
</style>
