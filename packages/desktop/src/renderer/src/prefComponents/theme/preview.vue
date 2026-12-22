<template>
  <span
    v-if="code"
    class="theme-preview code-preview"
    :style="codePreviewStyle(name)"
    aria-hidden="true"
  >
    <span class="preview-comment">// Aa</span>
    <span><span class="preview-keyword">const</span> <span class="preview-function">sum</span>(a) {</span>
    <span>&nbsp;&nbsp;<span class="preview-keyword">return</span> <span class="preview-string">"Aa"</span> + <span class="preview-number">42</span></span>
    <span>}</span>
  </span>
  <span
    v-else
    class="theme-preview"
    :style="themePreviewStyle(name)"
    aria-hidden="true"
  >
    <strong>Aa</strong>
    <span><span class="preview-link">Markdown</span> · Aa</span>
    <code>**Aa**</code>
  </span>
</template>

<script setup lang="ts">
import { codePreviewStyle, themePreviewStyle } from './previews'
defineProps<{ name: string; code?: boolean }>()
</script>

<style scoped>
.theme-preview {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 18px;
  border-radius: 5px;
  font-size: 13px;
  text-align: left;
  min-width: 0;
}
.theme-preview strong {
  font-size: 24px;
}
.preview-link { color: var(--preview-link); }
.code-preview { font-family: 'DejaVu Sans Mono', Consolas, monospace; font-size: 12px; gap: 2px; }
.preview-comment { color: var(--preview-comment); }
.preview-keyword { color: var(--preview-keyword); }
.preview-string { color: var(--preview-string); }
.preview-number { color: var(--preview-number); }
.preview-function { color: var(--preview-function); }
.theme-preview code {
  background: var(--preview-code);
  padding: 2px 6px;
  border-radius: 3px;
}
</style>
