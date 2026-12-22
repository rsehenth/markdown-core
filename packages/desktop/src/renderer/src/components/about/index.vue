<template>
  <el-dialog
    v-model="visible"
    class="mc-dialog about-dialog"
    :title="t('menu.help.about')"
    :show-close="false"
    width="min(460px, calc(100vw - 32px))"
    align-center
    destroy-on-close
    @opened="closeButton?.$el.focus()"
  >
    <about-content />
    <template #footer>
      <el-button
        ref="closeButton"
        type="primary"
        data-action="close-about"
        @click="visible = false"
      >
        {{ t('about.close') }}
      </el-button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { ref, onMounted, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import bus from '../../bus'
import AboutContent from './aboutContent.vue'

const { t } = useI18n()
const visible = ref(false)
const closeButton = ref<{ $el: HTMLElement } | null>(null)

const showDialog = () => {
  visible.value = true
  bus.emit('editor-blur')
}

onMounted(() => {
  bus.on('aboutDialog', showDialog)
})

onBeforeUnmount(() => {
  bus.off('aboutDialog', showDialog)
})
</script>
